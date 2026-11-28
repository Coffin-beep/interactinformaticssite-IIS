import { randomUUID } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export const VISITOR_COOKIE_NAME = "ege_demo_visitor";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface VisitorIdentity {
  userId: string;
  cookieValue: string | null;
}

export function getVisitorIdentity(request: NextRequest): VisitorIdentity {
  const existing = request.cookies.get(VISITOR_COOKIE_NAME)?.value;
  if (existing && UUID_PATTERN.test(existing)) {
    return { userId: `guest-${existing}`, cookieValue: null };
  }
  const cookieValue = randomUUID();
  return { userId: `guest-${cookieValue}`, cookieValue };
}

export function setVisitorCookie(response: NextResponse, cookieValue: string | null): NextResponse {
  if (cookieValue) {
    response.cookies.set(VISITOR_COOKIE_NAME, cookieValue, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
  return response;
}
