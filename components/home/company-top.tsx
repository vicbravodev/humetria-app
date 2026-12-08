import { useHome } from "../../hooks/use-home";
import { useSession } from "../../hooks/use-session";
import { HomeHeader } from "./home-header";

/** The company above the title of every tab, as the canvas draws them; the account in glass except on the account itself. */
export function CompanyTop({ account = true }: { account?: boolean }) {
  const session = useSession((state) => state.session);
  const { data } = useHome(session);
  if (data === undefined) return null;
  return <HomeHeader company={data.company.name} person={account ? data.person.fullName : null} />;
}
