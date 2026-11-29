/**
 * Centralized API Client for SHOPY Frontend
 * All requests use relative URLs under /api/v1/ as required by ITU CN Manual.
 * Nginx on VM1 proxies /api/ requests to VM2 standalone backend.
 */

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(/\/+$/, "");

export function getApiUrl(endpoint: string): string {
  if (/^https?:\/\//i.test(endpoint)) return endpoint;
  if (endpoint.startsWith("/api/v1")) {
    return `${API_BASE}${endpoint.slice("/api/v1".length)}`;
  }
  if (endpoint.startsWith("/api")) return endpoint;
  return `${API_BASE}${endpoint.startsWith("/") ? "" : "/"}${endpoint}`;
}

export async function fetchApi<T = any>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const url = getApiUrl(endpoint);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `API request failed with status ${res.status}`);
  }

  return data as T;
}

export async function getHealth() {
  return fetchApi("/health");
}

export async function getCategories() {
  const res = await fetchApi<{ success: boolean; categories: any[] }>("/categories");
  return res.categories || [];
}

export async function getProducts(params: Record<string, any> = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") {
      query.set(k, String(v));
    }
  });
  const qs = query.toString() ? `?${query.toString()}` : "";
  const res = await fetchApi<{ success: boolean; products: any[] }>(`/products${qs}`);
  return res.products || [];
}

export async function getProduct(idOrSlug: string) {
  const res = await fetchApi<{ success: boolean; product: any }>(`/products/${idOrSlug}`);
  return res.product;
}

export async function getHomepage() {
  return fetchApi("/homepage");
}

export async function getLandingPages(activeOnly = true) {
  const res = await fetchApi<{ success: boolean; pages: any[] }>(
    `/pages?active=${activeOnly ? "true" : "false"}`
  );
  return res.pages || [];
}

export async function getLandingPage(slug: string) {
  const res = await fetchApi<{ success: boolean; page: any }>(`/pages/${encodeURIComponent(slug)}`);
  return res.page;
}

export async function getProductReviews(productId: string, limit = 20) {
  return fetchApi<{ success: boolean; reviews: any[]; summary: any }>(
    `/reviews?productId=${encodeURIComponent(productId)}&limit=${limit}`
  );
}

export async function getStoreSettings() {
  const res = await fetchApi<{ success: boolean; settings: any }>("/settings");
  return res.settings;
}

export async function getNavigation() {
  const res = await fetchApi<{ success: boolean; navigation: any[] }>("/navigation");
  return res.navigation || [];
}

export async function submitInquiry(data: { name: string; email: string; subject: string; message: string; phone: string }) {
  return fetchApi("/inquiries", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getInquiries() {
  const res = await fetchApi<{ success: boolean; inquiries: any[] }>("/inquiries");
  return res.inquiries || [];
}

export async function submitOrder(orderData: any) {
  return fetchApi("/orders", {
    method: "POST",
    body: JSON.stringify(orderData),
  });
}

export async function getOrders() {
  const res = await fetchApi<{ success: boolean; orders: any[] }>("/orders");
  return res.orders || [];
}

export async function getOrder(id: string) {
  const res = await fetchApi<{ success: boolean; order: any }>(`/orders/${id}`);
  return res.order;
}
