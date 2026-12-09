import { useLocation } from "react-router";

const orderPath = /^\/orders\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\/confirmation)?$/i;

export function useAuthReturnTo() {
  const { state } = useLocation();
  const path = state?.returnTo;
  if (path === "/cart" || (typeof path === "string" && orderPath.test(path))) {
    return path;
  }
  return "/account";
}
