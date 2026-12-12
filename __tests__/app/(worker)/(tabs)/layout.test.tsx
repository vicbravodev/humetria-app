import { render } from "@testing-library/react-native";

import TabsLayout from "../../../../app/(worker)/(tabs)/_layout";
import { useSession } from "../../../../hooks/use-session";

const mockOfflineSync = jest.fn();
const mockExpenseSync = jest.fn();

jest.mock("expo-router/native-tabs", () => {
  const Pass = () => null;
  return { NativeTabs: Object.assign(Pass, { Trigger: Object.assign(Pass, { Label: Pass, Icon: Pass, Badge: Pass }) }) };
});
jest.mock("expo-notifications", () => ({}));
jest.mock("../../../../hooks/use-home", () => ({ useHome: () => ({ data: undefined }) }));
jest.mock("../../../../hooks/use-offline", () => ({ useOfflineSync: (session: unknown) => { mockOfflineSync(session); } }));
jest.mock("../../../../hooks/use-expense-queue", () => ({ useExpenseSync: (session: unknown) => { mockExpenseSync(session); } }));
jest.mock("../../../../hooks/use-notification-links", () => ({ useNotificationLinks: () => undefined }));
jest.mock("../../../../hooks/use-push-registration", () => ({ usePushRegistration: () => undefined }));

const SESSION = { slug: "acme", name: "Ana", token: "t-1" };

describe("the tabs", () => {
  it("upload what waits on the phone, the marks and the expenses, with the person's session", async () => {
    useSession.setState({ session: SESSION });

    await render(<TabsLayout />);

    expect(mockOfflineSync).toHaveBeenCalledWith(SESSION);
    expect(mockExpenseSync).toHaveBeenCalledWith(SESSION);
  });
});
