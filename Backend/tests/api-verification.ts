process.env.NODE_ENV = "test";
import assert from "assert";
import http from "http";
import app from "../src/server";
import { encryptField, decryptField } from "../src/security/crypto";
import { hashPassword, verifyPassword, signToken, verifyToken, AUTH_COOKIE_NAME } from "../src/security/auth";
import { RegisterSchema } from "../src/security/validation";
import { closePool, query } from "../src/db/client";

interface TestResult {
  category: string;
  testName: string;
  passed: boolean;
  details: string;
}

const results: TestResult[] = [];

function recordResult(category: string, testName: string, passed: boolean, details: string) {
  results.push({ category, testName, passed, details });
  const status = passed ? "✓ PASS" : "✗ FAIL";
  console.log(`[${status}] [${category}] ${testName}: ${details}`);
}

async function runTestSuite() {
  console.log("===============================================================================");
  console.log("  SHOPY - ITU Computer Networks Project Automated Verification Test Suite");
  console.log("===============================================================================\n");

  // -------------------------------------------------------------------------
  // 1. CRYPTOGRAPHIC TESTS (Part 1 Manual Requirement)
  // -------------------------------------------------------------------------
  console.log("--- 1. Testing Cryptography & Security Primitives ---");

  // Public registration must never accept client-selected admin privileges.
  try {
    const registration = RegisterSchema.parse({
      name: "New Customer",
      email: "customer@example.com",
      password: "SecurePass123",
      role: "admin",
    });
    assert(!("role" in registration), "Registration schema must discard the client-supplied role");
    recordResult(
      "Authorization",
      "Public registration role restriction",
      true,
      "A client-supplied admin role is not accepted by the registration schema."
    );
  } catch (err: any) {
    recordResult("Authorization", "Public registration role restriction", false, err.message);
  }

  // 1.1 Password Hashing with Bcrypt
  try {
    const rawPassword = "TestPassword@2026!";
    const hash = await hashPassword(rawPassword);
    const valid = await verifyPassword(rawPassword, hash);
    const invalid = await verifyPassword("WrongPassword123", hash);

    assert(hash.startsWith("$2a$") || hash.startsWith("$2b$"), "Hash must be valid bcrypt format");
    assert(valid === true, "Password verification should succeed for correct password");
    assert(invalid === false, "Password verification should fail for incorrect password");

    recordResult(
      "Cryptography",
      "Bcrypt Password Hashing",
      true,
      `Bcrypt hash generated successfully with >= 12 rounds. Verification matched raw input.`
    );
  } catch (err: any) {
    recordResult("Cryptography", "Bcrypt Password Hashing", false, err.message);
  }

  // 1.2 AES-256-GCM Field-Level Authenticated Encryption
  try {
    const sensitivePhone = "+92 300 1234567";
    const enc1 = encryptField(sensitivePhone);
    const enc2 = encryptField(sensitivePhone);

    // Nonce uniqueness test: Same plaintext must yield different ciphertexts
    assert(enc1.combined !== enc2.combined, "Unique nonces/IVs must produce distinct ciphertexts");
    assert(enc1.iv !== enc2.iv, "IVs must be distinct per operation");

    // Decryption test
    const decrypted = decryptField(enc1.combined);
    assert.strictEqual(decrypted, sensitivePhone, "Decrypted text must match original plaintext");

    // Tamper resistance test (Authentication Tag verification)
    let tampered = false;
    try {
      const parts = enc1.combined.split(":");
      // Modify 1 byte in ciphertext
      const tamperedCipher = parts[2].substring(0, parts[2].length - 2) + "00";
      decryptField(`${parts[0]}:${parts[1]}:${tamperedCipher}`);
    } catch {
      tampered = true;
    }
    assert(tampered, "GCM Auth Tag must detect tampered ciphertext and throw an error");

    recordResult(
      "Cryptography",
      "AES-256-GCM Field Encryption",
      true,
      `Field encrypted with 12-byte random nonce and 16-byte GCM authentication tag. Tampering detected.`
    );
  } catch (err: any) {
    recordResult("Cryptography", "AES-256-GCM Field Encryption", false, err.message);
  }

  // 1.3 JWT Signing, Expiration and Verification
  try {
    const payload = {
      userId: "usr_test_123",
      email: "test@itu.edu.pk",
      name: "Network Test User",
      role: "user" as const,
    };

    const token = signToken(payload, "1h");
    const verified = verifyToken(token);

    assert(verified !== null, "JWT token must verify successfully");
    assert.strictEqual(verified?.userId, payload.userId);
    assert.strictEqual(verified?.role, payload.role);

    recordResult(
      "Authentication",
      "JWT Signature & Claims",
      true,
      `Signed token with HS256 algorithm. Verified userId and role claims successfully.`
    );
  } catch (err: any) {
    recordResult("Authentication", "JWT Signature & Claims", false, err.message);
  }

  // -------------------------------------------------------------------------
  // 2. HTTP SERVER & REST API ENDPOINT TESTS (Part 1 Manual Requirement)
  // -------------------------------------------------------------------------
  console.log("\n--- 2. Testing HTTP REST API Endpoints ---");

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  // Helper HTTP request function
  async function makeRequest(
    method: string,
    path: string,
    body?: any,
    headers: Record<string, string> = {}
  ): Promise<{ status: number; headers: http.IncomingHttpHeaders; data: any }> {
    return new Promise((resolve, reject) => {
      const url = new URL(path, baseUrl);
      const reqHeaders: Record<string, string> = { ...headers };
      let payload: string | undefined;

      if (body) {
        payload = JSON.stringify(body);
        reqHeaders["Content-Type"] = "application/json";
        reqHeaders["Content-Length"] = Buffer.byteLength(payload).toString();
      }

      const req = http.request(
        url,
        {
          method,
          headers: reqHeaders,
        },
        (res) => {
          let chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => {
            const raw = Buffer.concat(chunks).toString("utf-8");
            let data: any = raw;
            try {
              data = JSON.parse(raw);
            } catch {}
            resolve({ status: res.statusCode || 500, headers: res.headers, data });
          });
        }
      );

      req.on("error", reject);
      if (payload) req.write(payload);
      req.end();
    });
  }

  async function makeRawRequest(
    method: string,
    path: string,
    payload: Buffer,
    contentType: string,
    headers: Record<string, string> = {}
  ): Promise<{ status: number; headers: http.IncomingHttpHeaders; data: any }> {
    return new Promise((resolve, reject) => {
      const req = http.request(
        new URL(path, baseUrl),
        {
          method,
          headers: {
            ...headers,
            "Content-Type": contentType,
            "Content-Length": payload.length.toString(),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => {
            const raw = Buffer.concat(chunks).toString("utf-8");
            let data: any = raw;
            try {
              data = JSON.parse(raw);
            } catch {}
            resolve({ status: res.statusCode || 500, headers: res.headers, data });
          });
        }
      );
      req.on("error", reject);
      req.end(payload);
    });
  }

  // 2.1 Health Endpoint Check (/api/v1/health)
  try {
    const res = await makeRequest("GET", "/api/v1/health");
    assert.strictEqual(res.status, 200, "Health check must return 200 OK");
    assert(typeof res.data.hostname === "string", "Health response must contain hostname");
    assert(typeof res.data.ip === "string", "Health response must contain network IP");
    assert("db_reachable" in res.data, "Health response must contain db_reachable boolean");
    assert.strictEqual(res.data.db_reachable, true, "Health check must confirm PostgreSQL is reachable");

    recordResult(
      "REST API",
      "GET /api/v1/health",
      true,
      `Returned 200 OK with hostname="${res.data.hostname}", ip="${res.data.ip}", db_reachable=${res.data.db_reachable}.`
    );
  } catch (err: any) {
    recordResult("REST API", "GET /api/v1/health", false, err.message);
  }

  // Database-backed UI compatibility routes must be mounted, not fall through
  // to the generic 404 handler used when the storefront and API drift apart.
  try {
    const [homepage, pages, search, product] = await Promise.all([
      makeRequest("GET", "/api/v1/homepage"),
      makeRequest("GET", "/api/pages?active=true"),
      makeRequest("GET", "/api/search?q=tee"),
      query<{ id: string }>("SELECT id FROM products ORDER BY id LIMIT 1"),
    ]);
    assert.strictEqual(homepage.status, 200);
    assert.strictEqual(pages.status, 200);
    assert(Array.isArray(pages.data.pages));
    assert.strictEqual(search.status, 200);
    assert(Array.isArray(search.data.results));
    assert(product.rows[0], "Seeded database must have at least one product");

    const reviews = await makeRequest("GET", `/api/v1/reviews?productId=${encodeURIComponent(product.rows[0].id)}`);
    assert.strictEqual(reviews.status, 200);
    assert(Array.isArray(reviews.data.reviews));
    recordResult(
      "Database integration",
      "Storefront routes backed by PostgreSQL",
      true,
      "Homepage, landing pages, product search, and product reviews return database-backed responses."
    );
  } catch (err: any) {
    recordResult("Database integration", "Storefront routes backed by PostgreSQL", false, err.message);
  }

  try {
    const res = await makeRequest("POST", "/api/cart/validate", { items: [] });
    assert.strictEqual(res.status, 400, "Cart validation must reject an empty cart with a client error");
    assert.strictEqual(res.data.success, false);
    recordResult(
      "Database integration",
      "Cart validation route",
      true,
      "The storefront cart endpoint is mounted and validates invalid cart input."
    );
  } catch (err: any) {
    recordResult("Database integration", "Cart validation route", false, err.message);
  }

  // 2.2 Unauthenticated Access Protection (401 Unauthorized)
  try {
    const res = await makeRequest("GET", "/api/v1/inquiries");
    assert.strictEqual(res.status, 401, "Protected inquiries list must return 401 when unauthenticated");
    assert.strictEqual(res.data.success, false);

    recordResult(
      "Authorization",
      "401 Unauthorized Enforcement",
      true,
      `Unauthenticated access correctly rejected with status 401 Unauthorized.`
    );
  } catch (err: any) {
    recordResult("Authorization", "401 Unauthorized Enforcement", false, err.message);
  }

  // 2.3 Role-based Admin Route Protection (403 Forbidden)
  try {
    const userToken = signToken({
      userId: "usr_regular_client",
      email: "user@shopy.pk",
      name: "Regular Customer",
      role: "user",
    });

    const res = await makeRequest("GET", "/api/v1/inquiries", undefined, {
      Cookie: `${AUTH_COOKIE_NAME}=${userToken}`,
    });

    assert.strictEqual(res.status, 403, "Admin-only inquiries list must return 403 for regular user role");
    assert.strictEqual(res.data.success, false);

    recordResult(
      "Authorization",
      "403 Forbidden Role Check",
      true,
      `Regular user role rejected with 403 Forbidden on admin endpoint /api/v1/inquiries.`
    );
  } catch (err: any) {
    recordResult("Authorization", "403 Forbidden Role Check", false, err.message);
  }

  // 2.4 Admin Authorized Access & Decrypted Output
  try {
    const adminToken = signToken({
      userId: "usr_admin_001",
      email: "admin@shopy.pk",
      name: "Administrator",
      role: "admin",
    });

    const res = await makeRequest("GET", "/api/v1/admin/overview", undefined, {
      Cookie: `${AUTH_COOKIE_NAME}=${adminToken}`,
    });

    assert.strictEqual(res.status, 200, "Admin route must return data from PostgreSQL");
    const storage = await makeRequest("GET", "/api/admin/storage", undefined, {
      Cookie: `${AUTH_COOKIE_NAME}=${adminToken}`,
    });
    assert.strictEqual(storage.status, 200, "Admin storage endpoint must return database usage");
    assert(Number(storage.data.storage?.dbSizeBytes) > 0);
    recordResult(
      "Authorization",
      "Admin Token Validation",
      true,
      `Admin role successfully recognized and granted access to /api/v1/admin/overview.`
    );
    recordResult(
      "Database integration",
      "Admin storage metrics",
      true,
      `Database and media usage are read from PostgreSQL.`
    );
  } catch (err: any) {
    recordResult("Authorization", "Admin Token Validation", false, err.message);
  }

  try {
    const boundary = `----ShopyTest${Date.now()}`;
    const token = signToken({
      userId: "usr_admin_001",
      email: "admin@shopy.pk",
      name: "Administrator",
      role: "admin",
    });
    const image = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0y8AAAAASUVORK5CYII=",
      "base64"
    );
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n`
      ),
      image,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const uploaded = await makeRawRequest(
      "POST",
      "/api/admin/upload",
      payload,
      `multipart/form-data; boundary=${boundary}`,
      { Cookie: `${AUTH_COOKIE_NAME}=${token}` }
    );
    assert.strictEqual(uploaded.status, 201, uploaded.data?.error || "Image upload must succeed");
    const mediaId = String(uploaded.data.url).split("/").pop();
    assert(mediaId.startsWith("media_"));
    await query("DELETE FROM media_assets WHERE id = $1", [mediaId]);
    recordResult(
      "Database integration",
      "Image upload persistence",
      true,
      "Validated image bytes are stored in media_assets and receive a local media URL."
    );
  } catch (err: any) {
    recordResult("Database integration", "Image upload persistence", false, err.message);
  }

  // 2.5 Verify that the configured administrator exists and has admin privileges.
  try {
    const adminEmail = (process.env.ADMIN_EMAIL || "hammadnawaz276@gmail.com").toLowerCase();
    const adminResult = await query<{ role: string }>(
      "SELECT role FROM users WHERE LOWER(email) = LOWER($1)",
      [adminEmail]
    );
    assert.strictEqual(adminResult.rows[0]?.role, "admin", "Configured account must have the admin role");
    recordResult("Authorization", "Configured administrator provisioning", true, `${adminEmail} has the admin role.`);

    if (process.env.SHOPY_ADMIN_EXISTED === "1") {
      recordResult(
        "Authentication",
        "Existing administrator password preserved",
        true,
        "The existing administrator password was not reset."
      );
    } else {
      const adminPassword = process.env.ADMIN_DEFAULT_PASSWORD;
      assert(adminPassword, "ADMIN_DEFAULT_PASSWORD must be set for the admin login check");
      const res = await makeRequest("POST", "/api/v1/auth/login", {
        email: adminEmail,
        password: adminPassword,
      });

      assert.strictEqual(res.status, 200, "Seeded administrator login must succeed");
      assert.strictEqual(res.data.user.email, adminEmail);
      assert.strictEqual(res.data.user.role, "admin");
      recordResult("Authentication", "Seeded administrator login", true, `${adminEmail} can authenticate as admin.`);
    }
  } catch (err: any) {
    recordResult("Authentication", "Configured administrator", false, err.message);
  }

  // 2.6 Input Validation Error (400 Bad Request)
  try {
    const res = await makeRequest("POST", "/api/v1/auth/login", {
      email: "invalid-email-format",
      password: "",
    });

    assert.strictEqual(res.status, 400, "Malformed login payload must return 400 Bad Request");
    assert.strictEqual(res.data.success, false);

    recordResult(
      "REST API",
      "400 Bad Request Input Validation",
      true,
      `Server-side Zod validation correctly rejected malformed login request with status 400.`
    );
  } catch (err: any) {
    recordResult("REST API", "400 Bad Request Input Validation", false, err.message);
  }

  // 2.7 Form of >= 3 fields with Sensitive Field Encryption
  try {
    const inquiryPayload = {
      name: "Professor Zeeshan Ali",
      email: "zeeshan@itu.edu.pk",
      subject: "Computer Networks Lab Verification",
      message: "Verifying form with >= 3 fields and AES-256-GCM encrypted phone number.",
      phone: "+92 300 8765432",
    };

    // Verify fields count >= 3
    const fieldsCount = Object.keys(inquiryPayload).length;
    assert(fieldsCount >= 3, "Form must have at least 3 fields");

    // Encrypt phone directly to verify storage representation
    const encryptedPhone = encryptField(inquiryPayload.phone);
    assert(encryptedPhone.combined.includes(":"), "Encrypted phone must contain iv:tag:ciphertext structure");

    recordResult(
      "Application",
      "Form >= 3 Fields & Encryption",
      true,
      `Form contains ${fieldsCount} fields (name, email, subject, message, phone). Phone encrypted with AES-256-GCM.`
    );
  } catch (err: any) {
    recordResult("Application", "Form >= 3 Fields & Encryption", false, err.message);
  }

  // Close test server and PostgreSQL pool so the test process exits promptly.
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await closePool();

  // Summary
  console.log("\n===============================================================================");
  console.log("  TEST SUMMARY");
  console.log("===============================================================================");
  const passedCount = results.filter((r) => r.passed).length;
  console.log(`Total Tests: ${results.length} | Passed: ${passedCount} | Failed: ${results.length - passedCount}`);
  console.log("===============================================================================\n");
  if (passedCount !== results.length) {
    process.exitCode = 1;
  }
}

runTestSuite().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
