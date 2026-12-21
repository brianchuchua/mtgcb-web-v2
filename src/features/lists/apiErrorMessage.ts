// RTK Query rejects with { status, data: ApiResponse }. Pull the API's own message out of it.
export const apiErrorMessage = (error: unknown, fallback: string): string => {
  const message = (error as { data?: { error?: { message?: unknown } } })?.data?.error?.message;
  return typeof message === 'string' && message.trim() ? message : fallback;
};

export const apiErrorStatus = (error: unknown): number | undefined => {
  const status = (error as { status?: unknown })?.status;
  return typeof status === 'number' ? status : undefined;
};
