import { ControlStoreProvider } from "../../lib/control-store";

export default function DisplayLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <ControlStoreProvider mode="display">{children}</ControlStoreProvider>;
}
