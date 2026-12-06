export function createRequireCustomer(findProfileByAuthUserId) {
  return async function requireCustomer(req, res, next) {
    const userId = req.auth?.userId;

    if (typeof userId !== "string" || !userId.trim()) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    let profile;

    try {
      profile = await findProfileByAuthUserId(userId, req);
    } catch {
      return res.status(503).json({
        message: "Profile service unavailable",
      });
    }

    if (
      !profile ||
      profile.auth_user_id !== userId ||
      profile.role !== "customer" ||
      typeof profile.id !== "string" ||
      !profile.id.trim()
    ) {
      return res.status(403).json({
        message: "Customer access required",
      });
    }

    req.auth = {
      ...req.auth,
      profileId: profile.id,
      role: profile.role,
    };

    return next();
  };
}
