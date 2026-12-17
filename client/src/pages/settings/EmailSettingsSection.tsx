import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";

export default function EmailSettingsSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          Email Settings
        </h2>
        <p className="mt-1 text-support text-muted">
          SMTP connection and sender information for invoice emails.
        </p>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">SMTP Configuration</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Host">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Port">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Encryption">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Username">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="Password">
            {(props) => <Input {...props} type="password" readOnly />}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Sender &amp; Test Email</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="From Name">
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField label="From Email">
            {(props) => <Input {...props} type="email" readOnly />}
          </FormField>

          <FormField label="Test Recipient">
            {(props) => <Input {...props} type="email" readOnly />}
          </FormField>
        </div>
      </div>

      <p className="text-support text-muted">
        Email Settings is currently read-only. Configuration, saving, and test
        email delivery will be enabled after the approved backend integration is
        available.
      </p>
    </div>
  );
}
