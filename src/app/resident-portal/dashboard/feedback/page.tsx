import type { Metadata } from "next";
import { FeedbackForm } from "@/components/portal/FeedbackForm";
import { requirePortalPage } from "@/lib/portal/data";

export const metadata: Metadata = {
  title: "Feedback",
};

export default async function ResidentDashboardFeedbackPage() {
  const { data } = await requirePortalPage();
  return (
    <FeedbackForm
      topics={data.feedback.topics}
      ratingLabels={data.feedback.ratingLabels}
      maxLength={data.feedback.maxLength}
      phone={data.buildingTeam.phone}
    />
  );
}
