import { type DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    mustChangePassword?: boolean;
    remember?: boolean;
    role?: string;
  }

  interface Session {
    user: {
      id: string;
      mustChangePassword?: boolean;
      remember?: boolean;
      role?: string;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    mustChangePassword?: boolean;
    remember?: boolean;
    lastActive?: number;
    role?: string;
  }
}
