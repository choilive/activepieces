import {
  CreateAiToolConfigRequest,
  UpdateAiToolConfigRequest,
} from '@activepieces/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AxiosError } from 'axios';

import { aiToolConfigApi } from '../api/ai-tool-config-api';

export const aiToolConfigKeys = {
  all: ['ai-tool-configs'] as const,
};

export const aiToolConfigQueries = {
  useAiToolConfigs: () => {
    return useQuery({
      queryKey: aiToolConfigKeys.all,
      queryFn: () => aiToolConfigApi.list(),
    });
  },
};

export const aiToolConfigMutations = {
  useUpsertAiToolConfig: ({ onSuccess, onError }: MutationOptions) =>
    useMutation({
      mutationFn: (request: CreateAiToolConfigRequest) =>
        aiToolConfigApi.upsert(request),
      onSuccess,
      onError,
    }),
  useUpdateAiToolConfig: ({ onSuccess, onError }: MutationOptions) =>
    useMutation({
      mutationFn: ({
        id,
        request,
      }: {
        id: string;
        request: UpdateAiToolConfigRequest;
      }) => aiToolConfigApi.update(id, request),
      onSuccess,
      onError,
    }),
  useDeleteAiToolConfig: ({ onSuccess, onError }: MutationOptions) =>
    useMutation({
      mutationFn: (id: string) => aiToolConfigApi.delete(id),
      onSuccess,
      onError,
    }),
};

type MutationOptions = {
  onSuccess: () => void;
  onError: (
    error: AxiosError<{ message?: string; params?: { message: string } }>,
  ) => void;
};
