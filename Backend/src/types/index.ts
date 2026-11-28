export type UserRole = "user" | "admin";

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: Date;
  updated_at: Date;
}

export interface TokenPayload {
  userId: string;
  email: string;
  name: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

export interface InquiryRecord {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  phone_encrypted: string;
  phone_last4?: string;
  phone_decrypted?: string;
  status: string;
  created_at: Date;
}

export interface ProductRecord {
  id: string;
  name: string;
  slug: string;
  category_id?: string;
  category_slug: string;
  category_label: string;
  price: number;
  original_price?: number;
  description: string;
  tag?: string;
  images: string[];
  colors: any[];
  sizes: string[];
  featured: boolean;
  in_stock: boolean;
  stock_count: number;
  created_at: Date;
  updated_at: Date;
}

export interface CategoryRecord {
  id: string;
  slug: string;
  name: string;
  tagline?: string;
  image: string;
  description?: string;
  featured: boolean;
  created_at: Date;
}

export interface OrderRecord {
  id: string;
  order_number: string;
  user_id?: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  status: string;
  payment_status: string;
  payment_method: string;
  shipping_address: any;
  items?: any[];
  notes?: string;
  created_at: Date;
}
