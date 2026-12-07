import { Redirect, useLocalSearchParams } from "expo-router";

/** The invitation's link with its company (`/me/{slug}/link/{token}`) opened the app: on to registering, with its token. */
export default function CompanyLink() {
  const { token = "" } = useLocalSearchParams<{ token?: string }>();
  return <Redirect href={{ pathname: "/link-entry", params: { token } }} />;
}
