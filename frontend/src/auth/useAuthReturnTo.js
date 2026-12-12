import { useLocation } from "react-router";

const orderPath =
  /^\/orders\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/confirmation)?$/i;

const vendorPath =
  /^\/vendors\/0*[1-9][0-9]*(?:\/(?:dashboard(?:\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})?|profile|status|manage-menu|orders))?\/?$/;

export function useAuthReturnTo() {
  const { state } = useLocation();
  const path = state?.returnTo;

  if (
    typeof path === "string" &&
    (
      path === "/cart" ||
      orderPath.test(path) ||
      vendorPath.test(path)
    )
  ) {
    return path;
  }

  return "/account";
}
