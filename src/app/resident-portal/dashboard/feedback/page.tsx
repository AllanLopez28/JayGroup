import type { Metadata } from "next";
import { FeedbackForm } from "@/components/portal/FeedbackForm";
import { portalDemoData } from "@/lib/data/portal-demo";

export const metadata: Metadata = {
  title: "Feedback",
};

export default function ResidentDashboardFeedbackPage() {
  return (
    <FeedbackForm
      topics={portalDemoData.feedback.topics}
      ratingLabels={portalDemoData.feedback.ratingLabels}
      maxLength={portalDemoData.feedback.maxLength}
      phone={portalDemoData.buildingTeam.phone}
    />
  );
}
