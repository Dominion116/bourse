import type { Order } from '../data/types';
import { AssetToken } from './parts';
import { Money, batchLine, findAsset, orderWorth, useBatch, useBooks, useNow, useStore } from './store';

export const unfinished = (orders: Order[]) => orders.filter((o) => o.state !== 'claimed');

function Row({ order }: { order: Order }) {
  const { quotes } = useBooks();
  const { openSheet } = useStore();
  const batch = useBatch(order.symbol, order.side, order.batchId);
  const now = useNow();
  const asset = findAsset(order.symbol)!;
  return (
    <li>
      <AssetToken asset={asset} />
      <div>
        <p className="rows__name">{order.side === 'buy' ? 'Buying' : 'Selling'} {order.symbol}</p>
        <p className="subtle num">{order.state === 'ready' ? 'It has settled and is ready to claim.' : order.state === 'canceled' ? 'The batch could not trade, so you can take this back.' : batchLine(batch, now)}{order.planId && ' It came from your plan.'}</p>
      </div>
      <p className="rows__value num"><Money of={orderWorth(order, quotes)} /></p>
      <button type="button" className={`btn btn--sm ${order.state === 'waiting' ? 'btn--secondary' : ''}`} onClick={() => openSheet({ orderId: order.id })}>{order.state === 'ready' ? 'Claim it' : order.state === 'canceled' ? 'Take it back' : 'View order'}<span className="sr-only"> for {order.symbol}</span></button>
    </li>
  );
}

/** Orders that still need something to happen. It takes no space when there are none. */
export function OpenOrders({ symbol }: { symbol?: string }) {
  const orders = unfinished(useBooks().orders).filter((o) => !symbol || o.symbol === symbol);
  if (!orders.length) return null;
  return (
    <section className="card" aria-labelledby="orders-title">
      <h2 id="orders-title">{orders.length === 1 ? 'One order is in progress' : `${orders.length} orders are in progress`}</h2>
      <ul className="rows rows--orders">{orders.map((o) => <Row key={o.id} order={o} />)}</ul>
    </section>
  );
}
