import { describe, expect, it, vi } from "vitest";
import User from "../models/User.js";
import { signAccessToken } from "../services/authService.js";
import { requireAuth } from "../middleware/auth.js";
import { requireRole } from "../middleware/requireRole.js";

function mockRes() {
  const res = { statusCode: 200, body: null };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (data) => {
    res.body = data;
    return res;
  };
  return res;
}

describe("Tenant isolation & RBAC middleware", () => {
  it("rejects requests without Bearer token", async () => {
    const req = { headers: {} };
    const res = mockRes();
    const next = vi.fn();

    await requireAuth(req, res, next);
    expect(res.statusCode).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("injects shopId from token into req.shopFilter", async () => {
    const fakeUser = {
      _id: "user_1",
      shopId: "shop_abc",
      role: "owner",
      phone: "9876543210",
      name: "Ramesh",
      language: "hi",
    };
    const token = signAccessToken(fakeUser);

    const selectMock = vi.fn().mockResolvedValue(fakeUser);
    vi.spyOn(User, "findOne").mockReturnValue({ select: selectMock });

    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    const next = vi.fn();

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalledOnce();
    expect(req.shopFilter).toEqual({ shopId: "shop_abc", deletedAt: null });
    expect(req.auth.role).toBe("owner");

    vi.restoreAllMocks();
  });

  it("blocks staff from owner-only actions", () => {
    const mw = requireRole("owner");
    const req = { auth: { role: "staff" } };
    const res = mockRes();
    const next = vi.fn();

    mw(req, res, next);
    expect(res.statusCode).toBe(403);
    expect(next).not.toHaveBeenCalled();
  });
});
