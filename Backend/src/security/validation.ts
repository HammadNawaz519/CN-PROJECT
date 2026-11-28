import { z } from "zod";

export const LoginSchema = z.object({
  email: z.string().email("A valid email address is required").max(255),
  password: z.string().min(1, "Password is required").max(100),
});

export const RegisterSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(150),
  email: z.string().email("A valid email address is required").max(255),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100)
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one number"),
  role: z.enum(["user", "admin"]).optional().default("user"),
});

export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(100)
    .regex(/[A-Z]/, "New password must contain at least one uppercase letter")
    .regex(/[a-z]/, "New password must contain at least one lowercase letter")
    .regex(/[0-9]/, "New password must contain at least one number"),
});

// Form containing at least three fields for Part 1 requirement
export const InquirySchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(150),
  email: z.string().email("A valid email address is required").max(255),
  subject: z.string().min(3, "Subject must be at least 3 characters").max(255),
  message: z.string().min(5, "Message must be at least 5 characters").max(5000),
  phone: z.string().min(7, "Phone number must be at least 7 characters").max(30),
});

export const ProductSchema = z.object({
  name: z.string().min(2).max(255),
  slug: z.string().min(2).max(255),
  category_id: z.string().optional(),
  category_slug: z.string(),
  category_label: z.string(),
  price: z.number().positive(),
  original_price: z.number().positive().optional(),
  description: z.string(),
  tag: z.string().optional(),
  images: z.array(z.string()).default([]),
  colors: z.array(z.any()).default([]),
  sizes: z.array(z.string()).default([]),
  featured: z.boolean().default(false),
  in_stock: z.boolean().default(true),
  stock_count: z.number().int().nonnegative().default(0),
});
