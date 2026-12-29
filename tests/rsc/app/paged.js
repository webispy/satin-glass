'use client';
// A theme whose words are functions is made in a client module: React passes no functions from a server component
import { Pagination, ThemeProvider, createTheme } from '@satin-glass/react';

const theme = createTheme({ messages: { pagination: { page: (n) => `${n} 페이지로` } } });

export function Paged() {
  return <ThemeProvider theme={theme}><Pagination page={1} pageCount={3} onPageChange={() => {}} /></ThemeProvider>;
}
