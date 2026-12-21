import * as ticketService from './ticket.service.js';

export async function list(req, res) {
  res.json({ tickets: await ticketService.listTickets(req.user.id) });
}
