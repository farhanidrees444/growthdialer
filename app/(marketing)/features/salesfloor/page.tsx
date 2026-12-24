import { redirect } from 'next/navigation';

/** Live coaching is not in the app yet, so its page is not shown. The old address opens the features page. */
export default function SalesfloorPage() {
  redirect('/features');
}
