import { render } from "@testing-library/react-native";

import AccessLink from "../../../app/(auth)/access/[token]";
import CompanyLink from "../../../app/(auth)/me/[slug]/link/[token]";

const mockRedirect = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock("expo-router", () => ({
  Redirect: (props: { href: unknown }) => {
    mockRedirect(props.href);
    return null;
  },
  useLocalSearchParams: () => mockParams,
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe("an invitation's link opened in the app", () => {
  it("takes the token of /access/{token} to the registration", async () => {
    mockParams = { token: "abc123" };
    await render(<AccessLink />);

    expect(mockRedirect).toHaveBeenCalledWith({ pathname: "/link-entry", params: { token: "abc123" } });
  });

  it("takes the token of /me/{slug}/link/{token} to the registration", async () => {
    mockParams = { slug: "acme", token: "def456" };
    await render(<CompanyLink />);

    expect(mockRedirect).toHaveBeenCalledWith({ pathname: "/link-entry", params: { token: "def456" } });
  });
});
