import { useState } from "react";

import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import CompanyProfileSection from "./CompanyProfileSection";
import InvoiceSettingsSection from "./InvoiceSettingsSection";
import BankDetailsSection from "./BankDetailsSection";
import GSTExportSection from "./GSTExportSection";
import EmailSettingsSection from "./EmailSettingsSection";

const SETTINGS_SECTIONS = [
  { id: "company", label: "Company Profile" },
  { id: "invoice", label: "Invoice Settings" },
  { id: "bank", label: "Bank Details" },
  { id: "tax", label: "GST / Export" },
  { id: "email", label: "Email Settings" },
] as const;

type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

export default function SettingsPage() {
  const [activeSection, setActiveSection] =
    useState<SettingsSectionId>("company");

  const currentSection =
    SETTINGS_SECTIONS.find((section) => section.id === activeSection) ??
    SETTINGS_SECTIONS[0];

  return (
    <>
      <Breadcrumb items={[{ label: "Settings" }]} />

      <PageHeader
        title="Settings"
        description="Manage company and billing configuration."
      />

      <section
        className="ui-panel overflow-hidden"
        aria-labelledby="settings-section-title"
      >
        <nav
          aria-label="Settings sections"
          className="border-b border-border px-4 sm:px-6"
        >
          <div className="flex min-w-0 gap-1 overflow-x-auto">
            {SETTINGS_SECTIONS.map((section) => {
              const isActive = section.id === activeSection;

              return (
                <button
                  key={section.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveSection(section.id)}
                  className={[
                    "min-h-11 shrink-0 border-b-2 px-3 text-label font-medium",
                    isActive
                      ? "border-primary text-primary"
                      : "border-transparent text-ink hover:text-primary",
                  ].join(" ")}
                >
                  {section.label}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="p-4 sm:p-6">
          {activeSection === "company" ? (
            <CompanyProfileSection />
          ) : activeSection === "invoice" ? (
            <InvoiceSettingsSection />
          ) : activeSection === "bank" ? (
            <BankDetailsSection />
          ) : activeSection === "tax" ? (
            <GSTExportSection />
          ) : activeSection === "email" ? (
            <EmailSettingsSection />
          ) : (
            <>
              <h2 id="settings-section-title" className="ui-section-title">
                {currentSection.label}
              </h2>

              <p className="mt-2 text-support text-muted">
                Configuration for this section will follow the approved P03
                requirements.
              </p>
            </>
          )}
        </div>
      </section>
    </>
  );
}
