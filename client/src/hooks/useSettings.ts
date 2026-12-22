import { useContext } from "react";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createBankAccount,
  deleteBankAccount,
  getBankAccounts,
  getBillingSettings,
  getCompanySettings,
  getEmailSettings,
  getTaxSettings,
  sendTestEmail,
  setDefaultBankAccount,
  updateBankAccount,
  updateBillingSettings,
  updateCompanySettings,
  updateEmailSettings,
  updateTaxSettings,
  uploadCompanyLogo,
  uploadCompanySignature,
} from "../api/settings";
import type {
  BankAccountInput,
  BillingSettings,
  CompanySettings,
  EmailSettingsInput,
  TaxSettings,
  TestEmailRequest,
} from "../api/settings.schemas";
import { AuthContext } from "../auth/AuthContext";
import { getSessionGeneration } from "../api/sessionEvents";

export const settingsQueryKeys = {
  all: ["settings"] as const,
  company: ["settings", "company"] as const,
  billing: ["settings", "billing"] as const,
  banks: ["settings", "banks"] as const,
  tax: ["settings", "tax"] as const,
  email: ["settings", "email"] as const,
};

function useSettingsQueriesEnabled(): boolean {
  const auth = useContext(AuthContext);

  return auth === null || auth.state.status === "authenticated";
}

export function useCompanySettingsQuery() {
  const enabled = useSettingsQueriesEnabled();

  return useQuery({
    queryKey: settingsQueryKeys.company,
    queryFn: async ({ signal }) => (await getCompanySettings(signal)).data,
    enabled,
  });
}

export function useUpdateCompanySettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (company: CompanySettings) => updateCompanySettings(company),
    onSuccess: (response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      queryClient.setQueryData(settingsQueryKeys.company, response.data);
    },
  });
}

export function useUploadCompanyLogoMutation() {
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (file: File) => uploadCompanyLogo(file),
  });
}

export function useUploadCompanySignatureMutation() {
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (file: File) => uploadCompanySignature(file),
  });
}

export function useBillingSettingsQuery() {
  const enabled = useSettingsQueriesEnabled();

  return useQuery({
    queryKey: settingsQueryKeys.billing,
    queryFn: async ({ signal }) => (await getBillingSettings(signal)).data,
    enabled,
  });
}

export function useUpdateBillingSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (billing: BillingSettings) => updateBillingSettings(billing),
    onSuccess: (response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      queryClient.setQueryData(settingsQueryKeys.billing, response.data);
    },
  });
}

export function useBankAccountsQuery() {
  const enabled = useSettingsQueriesEnabled();

  return useQuery({
    queryKey: settingsQueryKeys.banks,
    queryFn: async ({ signal }) => (await getBankAccounts(signal)).data,
    enabled,
  });
}

export function useCreateBankAccountMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (bank: BankAccountInput) => createBankAccount(bank),
    onSuccess: async (_response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({
        queryKey: settingsQueryKeys.banks,
      });
    },
  });
}

export function useUpdateBankAccountMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: ({
      bankId,
      bank,
    }: {
      bankId: string;
      bank: BankAccountInput;
    }) => updateBankAccount(bankId, bank),
    onSuccess: async (_response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({
        queryKey: settingsQueryKeys.banks,
      });
    },
  });
}

export function useDeleteBankAccountMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (bankId: string) => deleteBankAccount(bankId),
    onSuccess: async (_response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({
        queryKey: settingsQueryKeys.banks,
      });
    },
  });
}

export function useSetDefaultBankAccountMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (bankId: string) => setDefaultBankAccount(bankId),
    onSuccess: async (_response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({
        queryKey: settingsQueryKeys.banks,
      });
    },
  });
}

export function useTaxSettingsQuery() {
  const enabled = useSettingsQueriesEnabled();

  return useQuery({
    queryKey: settingsQueryKeys.tax,
    queryFn: async ({ signal }) => (await getTaxSettings(signal)).data,
    enabled,
  });
}

export function useUpdateTaxSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (tax: TaxSettings) => updateTaxSettings(tax),
    onSuccess: (response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      queryClient.setQueryData(settingsQueryKeys.tax, response.data);
    },
  });
}

export function useEmailSettingsQuery() {
  const enabled = useSettingsQueriesEnabled();

  return useQuery({
    queryKey: settingsQueryKeys.email,
    queryFn: async ({ signal }) => (await getEmailSettings(signal)).data,
    enabled,
  });
}

export function useUpdateEmailSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (email: EmailSettingsInput) => updateEmailSettings(email),
    onSuccess: (response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      queryClient.setQueryData(settingsQueryKeys.email, response.data);
    },
  });
}

export function useSendTestEmailMutation() {
  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: (request: TestEmailRequest) => sendTestEmail(request),
  });
}
