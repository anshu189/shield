import TodayView from "@/components/am/today-view";

/* Shown only after sign-in (the login gate runs in the browser):
   skip Next's instant-navigation check for this page. */
export const instant = false;

export default function TodayPage() {
  return <TodayView />;
}
