import { Redirect, useLocalSearchParams } from "expo-router";

/** The invitation's short link (`/access/{token}`) opened the app: on to registering, with its token. */
export default function AccessLink() {
  const { token = "" } = useLocalSearchParams<{ token?: string }>();
  return <Redirect href={{ pathname: "/link-entry", params: { token } }} />;
}
