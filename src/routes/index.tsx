import { createFileRoute } from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { AdvisorApp } from "@/components/advisor/AdvisorApp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Poradce Životko – kalkulačka životního pojištění" },
      { name: "description", content: "Výpočet pojistných částek životního pojištění pro schůzky s klienty." },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <>
      <AdvisorApp />
      <Toaster />
    </>
  );
}
