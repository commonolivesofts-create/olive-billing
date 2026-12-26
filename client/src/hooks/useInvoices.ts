import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { getSessionGeneration } from "../api/sessionEvents";
import {
  attachInvoiceIrn,
  cancelInvoice,
  createInvoice,
  downloadInvoicePdf,
  generateInvoicePdf,
  getInvoice,
  getInvoiceEmails,
  issueInvoice,
  listInvoices,
  previewInvoice,
  reconcileInvoiceEmail,
  sendInvoiceEmail,
  updateInvoice,
} from "../api/invoices";
import type {
  EmailReconcileInput,
  EmailSendInput,
  InvoiceCancelInput,
  InvoiceDraftInput,
  InvoiceIrnInput,
  InvoiceListParams,
} from "../api/invoices.schemas";

export const invoiceQueryKeys = {
  all: ["invoices"] as const,
  list: (params: InvoiceListParams) => ["invoices", "list", params] as const,
  detail: (id: string) => ["invoices", "detail", id] as const,
  emails: (id: string) => ["invoices", "emails", id] as const,
  pdf: (id: string) => ["invoices", "pdf", id] as const,
};

export function useInvoiceListQuery(params: InvoiceListParams = {}) {
  return useQuery({
    queryKey: invoiceQueryKeys.list(params),
    queryFn: async ({ signal }) => {
      return listInvoices(params, signal);
    },
    placeholderData: keepPreviousData,
  });
}

export function useInvoiceDetailQuery(
  id: string | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: id ? invoiceQueryKeys.detail(id) : ["invoices", "detail", "none"],
    queryFn: async ({ signal }) => {
      if (!id) throw new Error("Invoice ID is required.");
      return getInvoice(id, signal);
    },
    enabled: enabled && Boolean(id),
  });
}

export function useInvoicePreviewMutation() {
  return useMutation({
    retry: false,
    mutationFn: async (input: InvoiceDraftInput) => {
      return previewInvoice(input);
    },
  });
}

export function useCreateInvoiceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async (input: InvoiceDraftInput) => {
      return createInvoice(input);
    },
    onSuccess: async (_response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
    },
  });
}

export function useUpdateInvoiceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async ({
      id,
      input,
      ifMatch,
    }: {
      id: string;
      input: InvoiceDraftInput;
      ifMatch?: string;
    }) => {
      return updateInvoice(id, input, ifMatch);
    },
    onSuccess: async (response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
      queryClient.setQueryData(
        invoiceQueryKeys.detail(response.data.id),
        response,
      );
    },
  });
}

export function useIssueInvoiceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async ({ id, ifMatch }: { id: string; ifMatch?: string }) => {
      return issueInvoice(id, ifMatch);
    },
    onSuccess: async (response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
      queryClient.setQueryData(
        invoiceQueryKeys.detail(response.data.id),
        response,
      );
    },
  });
}

export function useAttachInvoiceIrnMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async ({
      id,
      input,
      ifMatch,
    }: {
      id: string;
      input: InvoiceIrnInput;
      ifMatch?: string;
    }) => {
      return attachInvoiceIrn(id, input, ifMatch);
    },
    onSuccess: async (response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
      queryClient.setQueryData(
        invoiceQueryKeys.detail(response.data.id),
        response,
      );
    },
  });
}

export function useCancelInvoiceMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async ({
      id,
      input,
      ifMatch,
    }: {
      id: string;
      input: InvoiceCancelInput;
      ifMatch?: string;
    }) => {
      return cancelInvoice(id, input, ifMatch);
    },
    onSuccess: async (response, _variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
      queryClient.setQueryData(
        invoiceQueryKeys.detail(response.data.id),
        response,
      );
    },
  });
}

export function useGenerateInvoicePdfMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async (id: string) => {
      return generateInvoicePdf(id);
    },
    onSuccess: async (_response, id, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({ queryKey: invoiceQueryKeys.all });
      await queryClient.invalidateQueries({
        queryKey: invoiceQueryKeys.pdf(id),
      });
    },
  });
}

export function useDownloadInvoicePdfMutation() {
  return useMutation({
    retry: false,
    mutationFn: async ({
      id,
      download,
    }: {
      id: string;
      download?: boolean;
    }) => {
      return downloadInvoicePdf(id, download);
    },
  });
}

export function useInvoiceEmailsQuery(
  id: string | null | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: id ? invoiceQueryKeys.emails(id) : ["invoices", "emails", "none"],
    queryFn: async ({ signal }) => {
      if (!id) throw new Error("Invoice ID is required.");
      return getInvoiceEmails(id, signal);
    },
    enabled: enabled && Boolean(id),
  });
}

export function useSendInvoiceEmailMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async ({
      id,
      input,
    }: {
      id: string;
      input: EmailSendInput;
    }) => {
      return sendInvoiceEmail(id, input);
    },
    onSuccess: async (_response, variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({
        queryKey: invoiceQueryKeys.emails(variables.id),
      });
    },
  });
}

export function useReconcileInvoiceEmailMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    retry: false,
    onMutate: () => getSessionGeneration(),
    mutationFn: async ({
      id,
      key,
      input,
    }: {
      id: string;
      key: string;
      input: EmailReconcileInput;
    }) => {
      return reconcileInvoiceEmail(id, key, input);
    },
    onSuccess: async (_response, variables, generation) => {
      if (generation !== getSessionGeneration()) return;
      await queryClient.invalidateQueries({
        queryKey: invoiceQueryKeys.emails(variables.id),
      });
    },
  });
}
