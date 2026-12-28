import { QueryClient } from "@tanstack/react-query";

/** The app's one QueryClient. Here rather than in App.tsx so non-React code (payments) can refresh queries. */
export const queryClient = new QueryClient();
