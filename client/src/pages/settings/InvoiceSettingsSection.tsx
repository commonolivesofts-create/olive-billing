import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import Textarea from "../../components/ui/Textarea";

export default function InvoiceSettingsSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          Invoice Settings
        </h2>
        <p className="mt-1 text-support text-muted">
          Financial year numbering and default invoice information.
        </p>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">
          Financial Year &amp; Document Numbering
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            label="Financial Year"
            description="The financial year format will follow the approved sequence configuration."
          >
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Invoice Prefix">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Starting Number">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Padding">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Credit Note Prefix">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Debit Note Prefix">
            {(props) => <Input {...props} readOnly />}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Payment Defaults</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Due Days">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Currency">
            {(props) => <Input {...props} readOnly />}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Invoice Content</h3>

        <div className="mt-4 space-y-4">
          <FormField label="Terms">
            {(props) => <Textarea {...props} rows={3} readOnly />}
          </FormField>

          <FormField label="Notes">
            {(props) => <Textarea {...props} rows={3} readOnly />}
          </FormField>
        </div>
      </div>

      <p className="text-support text-muted">
        Invoice Settings is currently read-only. Numbering configuration,
        editing, and saving will be enabled after the approved backend
        integration is available.
      </p>
    </div>
  );
}
