import { ControlStoreProvider } from "../../lib/control-store";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ControlStoreProvider mode="controller">{children}</ControlStoreProvider>;
}
