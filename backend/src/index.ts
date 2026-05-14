import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { oauthRouter } from './routes/oauth';
import { actionsRouter } from './routes/actions';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({ origin: process.env.DASHBOARD_URL }));
app.use(express.json());

app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/oauth', oauthRouter);
app.use('/actions', actionsRouter);

app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
});
