import { Link, useParams } from "react-router";
import { billingPlanDetailFields, show } from "./billingPlanDetailFields";
import BillingPlanCyclesSection from "./BillingPlanCyclesSection";
import BillingPlanEventsSection from "./BillingPlanEventsSection";
import BillingPlanGenerateSection from "./BillingPlanGenerateSection";
import BillingPlanPauseSection from "./BillingPlanPauseSection";
import BillingPlanResumeSection from "./BillingPlanResumeSection";
import BillingPlanRenewSection from "./BillingPlanRenewSection";
import BillingPlanScheduleSection from "./BillingPlanScheduleSection";
import { getSafeErrorMessage } from "../../api/errors";
import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import ErrorState from "../../components/ui/ErrorState";
import LoadingState from "../../components/ui/LoadingState";
import { useBillingPlanDetailQuery } from "../../hooks/useBillingPlans";

export default function BillingPlanDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useBillingPlanDetailQuery(id);
  if (!id) return <ErrorState title="Billing plan ID is missing" description="Return to Billing Plans and choose a plan." />;
  if (query.isPending) return <LoadingState title="Loading billing plan..." />;
  if (query.isError) return <ErrorState title="Unable to load billing plan" description={getSafeErrorMessage(query.error)} onRetry={() => { void query.refetch(); }} />;
  const plan = query.data?.data;
  if (!plan) return <ErrorState title="Billing plan not found" description="The requested plan is unavailable." />;
  return (
    <div className="min-h-screen">
      <Breadcrumb items={[{ label: "Billing Plans" }, { label: plan.name }]} />
      <PageHeader title={plan.name} description="Recurring billing plan details and invoice lines." />
      <div className="mb-4 flex flex-wrap gap-3 text-label">
        <Link className="text-primary underline" to="/billing-plans">Back to Billing Plans</Link>
        <Link className="text-primary underline" to={`/billing-plans/${id}/edit`}>Edit Billing Plan</Link>
      </div>
      <section className="ui-panel mb-4 p-4" aria-label="Plan information">
        <h2 className="ui-section-title mb-4">Plan information</h2>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {billingPlanDetailFields(plan).map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-label text-muted">{label}</dt>
              <dd className="break-words text-body font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <BillingPlanGenerateSection key={id} plan={plan} />
      <BillingPlanPauseSection key={id} plan={plan} />
      <BillingPlanResumeSection key={id} plan={plan} />
      <BillingPlanRenewSection key={id} plan={plan} />
      <BillingPlanScheduleSection key={id} planId={id} />
      <BillingPlanCyclesSection key={id} planId={id} />
      <BillingPlanEventsSection key={id} planId={id} />
      <section className="ui-panel p-4" aria-label="Recurring invoice lines">
        <h2 className="ui-section-title mb-4">Recurring invoice lines</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-label">
            <thead><tr className="border-b border-border">
              <th className="p-2">#</th><th className="p-2">Description</th><th className="p-2">Unit</th>
              <th className="p-2">Quantity</th><th className="p-2">Unit rate</th>
              <th className="p-2">Discount</th><th className="p-2">SAC</th><th className="p-2">Tax rate ID</th>
            </tr></thead>
            <tbody>{plan.lines.map((line, index) => (
              <tr key={index} className="border-b border-border">
                <td className="p-2">{index + 1}</td><td className="p-2">{line.description}</td>
                <td className="p-2">{line.unit}</td><td className="p-2">{line.quantity}</td>
                <td className="p-2">{line.unitRate}</td><td className="p-2">{line.discountAmount}</td>
                <td className="p-2">{show(line.sacCode)}</td><td className="p-2">{show(line.taxRateId)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}