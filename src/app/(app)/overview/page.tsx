import OverviewView from "@/components/am/overview-view";

/* Shown only after sign-in (the login gate runs in the browser):
   skip Next's instant-navigation check for this page. */
export const instant = false;

export default function OverviewPage() {
  return <OverviewView />;
}
