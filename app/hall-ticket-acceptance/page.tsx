import { notFound } from 'next/navigation';
import HallTicketWorkspace from '../../components/hall-ticket/HallTicketWorkspace';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Hall Ticket acceptance',
  robots: { index: false, follow: false },
};

export default function HallTicketAcceptance() {
  if (process.env.NODE_ENV !== 'development' || process.env.MAHAVIRAA_LOCAL_ACCEPTANCE_RENDER !== '1') notFound();

  return (
    <main className="services">
      <div className="container">
        <h2>Local Hall Ticket acceptance</h2>
        <HallTicketWorkspace demo={false} localOperator />
      </div>
    </main>
  );
}
