import { currentQuestions } from '../_lib/questions';
import { handle } from '../_lib/errors';

export async function GET(req: Request) {
  void req.url; // keeps the handler dynamic
  return handle(async () => Response.json(currentQuestions()));
}
