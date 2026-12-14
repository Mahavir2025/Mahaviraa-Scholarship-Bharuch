'use client';

import dynamic from 'next/dynamic';

const HallTicketFlow = dynamic(() => import('../HallTicket'));

export default HallTicketFlow;
