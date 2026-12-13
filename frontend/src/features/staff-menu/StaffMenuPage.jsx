import { useMemo } from "react";
import { useParams } from "react-router";
import { useAuth } from "../../auth/AuthProvider.jsx";
import { createStaffMenuSource } from "../../services/staffMenuService.js";
import StaffMenuWorkspace from "./StaffMenuWorkspace.jsx";

export default function StaffMenuPage() {
  const { vendorId } = useParams();
  const { session, user } = useAuth();
  const token = session?.access_token;
  const source = useMemo(() => createStaffMenuSource(vendorId, token), [vendorId, token]);

  return <StaffMenuWorkspace key={`${user?.id}:${vendorId}`} source={source} />;
}
