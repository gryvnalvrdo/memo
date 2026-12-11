import { cache } from "react";
import { revalidateTag, unstable_cache } from "next/cache";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma, withDbRetry } from "@/lib/prisma";
import { getSessionSecretBytes } from "@/lib/security";

export const SESSION_COOKIE_NAME = "memo_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days persistent session

export interface SessionPayload {
  userId: string;
  email: string;
  name: string;
  role: "ADMIN" | "HRD";
  tokenVersion: number;
}

export async function createSessionJwt(payload: SessionPayload): Promise<string> {
  const secret = getSessionSecretBytes();
  return new SignJWT({
    email: payload.email,
    name: payload.name,
    role: payload.role,
    tv: payload.tokenVersion,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secret);
}

export async function verifySessionJwt(
  token: string
): Promise<SessionPayload | null> {
  try {
    const secret = getSessionSecretBytes();
    const { payload } = await jwtVerify(token, secret, {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.name !== "string" ||
      typeof payload.tv !== "number" ||
      (payload.role !== "ADMIN" && payload.role !== "HRD")
    ) {
      return null;
    }
    return {
      userId: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      tokenVersion: payload.tv,
    };
  } catch {
    return null;
  }
}

const getActiveUserByIdCached = unstable_cache(
  async (userIdStr: string) =>
    withDbRetry(async () => {
      const userId = BigInt(userIdStr);
      const user = await prisma.user.findFirst({
        where: { id: userId, isActive: true },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          tokenVersion: true,
        },
      });
      if (!user) return null;
      return {
        id: user.id.toString(),
        email: user.email,
        name: user.name,
        role: user.role,
        tokenVersion: user.tokenVersion,
      };
    }, 3),
  ["auth-user-v2"],
  { revalidate: 300, tags: ["auth-users"] }
);

export function invalidateAuthUserCache() {
  revalidateTag("auth-users");
}

export const getSessionUser = cache(async () => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const parsed = await verifySessionJwt(token);
  if (!parsed) return null;

  try {
    const cached = await getActiveUserByIdCached(parsed.userId);
    if (!cached || cached.tokenVersion !== parsed.tokenVersion) {
      return null;
    }
    return {
      id: BigInt(cached.id),
      email: cached.email,
      name: cached.name,
      role: cached.role,
      tokenVersion: cached.tokenVersion,
    };
  } catch {
    return null;
  }
});

export async function setSessionCookie(token: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    expires: new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000),
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}
