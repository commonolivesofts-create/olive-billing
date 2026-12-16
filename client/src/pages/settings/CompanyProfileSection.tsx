import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import Textarea from "../../components/ui/Textarea";

export default function CompanyProfileSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          Company Profile
        </h2>
        <p className="mt-1 text-support text-muted">
          Company information used for billing and business documents.
        </p>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Business Identity</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Legal Name">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField
            label="GST Registration Status"
            description="Registration status will be available after configuration is connected."
          >
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="GSTIN">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="PAN">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="CIN">
            {(props) => <Input {...props} readOnly />}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Registered Address</h3>

        <div className="mt-4 space-y-4">
          <FormField label="Billing Address">
            {(props) => <Textarea {...props} rows={3} readOnly />}
          </FormField>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <FormField label="State">
              {(props) => <Input {...props} readOnly />}
            </FormField>

            <FormField label="PIN Code">
              {(props) => <Input {...props} readOnly />}
            </FormField>

            <FormField label="Country">
              {(props) => <Input {...props} readOnly />}
            </FormField>
          </div>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Contact Information</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Email">
            {(props) => <Input {...props} type="email" readOnly />}
          </FormField>

          <FormField label="Phone">
            {(props) => <Input {...props} type="tel" readOnly />}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Branding</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <p className="ui-label">Company Logo</p>
            <div className="mt-2 rounded-control border border-dashed border-border p-5 text-center text-support text-muted">
              Logo upload will be available after integration.
            </div>
          </div>

          <div>
            <p className="ui-label">Authorized Signature</p>
            <div className="mt-2 rounded-control border border-dashed border-border p-5 text-center text-support text-muted">
              Signature upload will be available after integration.
            </div>
          </div>
        </div>
      </div>

      <p className="text-support text-muted">
        Company Profile is currently read-only. Editing and saving will be
        enabled after the approved backend integration is available.
      </p>
    </div>
  );
}
