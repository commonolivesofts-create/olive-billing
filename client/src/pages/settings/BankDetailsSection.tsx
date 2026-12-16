import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";

export default function BankDetailsSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          Bank Details
        </h2>
        <p className="mt-1 text-support text-muted">
          Default bank information used for invoice payment instructions.
        </p>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Bank Account Information</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Bank Name">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Account Holder">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Account Number">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="IFSC">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField
            label="SWIFT"
            description="If needed for international payments."
          >
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Branch">
            {(props) => <Input {...props} readOnly />}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Digital Payment</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="UPI ID" description="Optional.">
            {(props) => <Input {...props} readOnly />}
          </FormField>
        </div>
      </div>

      <p className="text-support text-muted">
        Bank Details is currently read-only. Editing and saving will be enabled
        after the approved backend integration is available.
      </p>
    </div>
  );
}
