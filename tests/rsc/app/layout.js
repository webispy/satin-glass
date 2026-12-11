// A server component (Next.js App Router's default), set up the way the README shows
import { ThemeProvider, createTheme } from '@satin-glass/react';
import '@satin-glass/react/styles.css';

const theme = createTheme({ locale: 'ko-KR' });

export default function RootLayout({ children }) {
  return <html lang="ko"><body><ThemeProvider theme={theme}>{children}</ThemeProvider></body></html>;
}
