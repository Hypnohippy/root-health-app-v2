import { notFound } from "next/navigation";
import RootHealthFamilyHub from "../RootHealthFamilyHub";
import { FAMILY_NAV_ITEMS } from "../content";
export const dynamic = "force-dynamic";
export default async function FamilySectionPage({ params }) {
  const { section } = await params;
  if (!FAMILY_NAV_ITEMS.some((item) => item.slug === section)) notFound();
  return <RootHealthFamilyHub section={section} />;
}
