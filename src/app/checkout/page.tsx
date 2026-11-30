import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckoutForm } from '@/components/CheckoutForm';
import { STORE, storeAddress } from '@/config/store';
import { cardPaymentsReady } from '@/lib/orders';

export const metadata: Metadata = { title: 'Pagar', robots: { index: false } };
export const dynamic = 'force-dynamic';

export default function CheckoutPage() {
  const ready = cardPaymentsReady();
  return (
    <section className="gutter mx-auto flex max-w-[1100px] flex-col gap-8 pb-20 pt-10 md:px-10">
      <nav aria-label="Ruta" className="flex gap-2 text-xs text-muted">
        <Link href="/">Inicio</Link><span>/</span><span className="text-ink">Pagar</span>
      </nav>
      <h1 className="display m-0 text-[clamp(36px,5vw,56px)] leading-none">Pagar</h1>
      {ready ? (
        <CheckoutForm
          pickup={storeAddress()}
          freeShippingFrom={STORE.freeShippingFrom}
          shippingFee={STORE.shippingFee}
          shippingArea={STORE.shippingArea}
        />
      ) : (
        <p className="m-0 max-w-[560px] text-[15px] leading-relaxed">
          El pago con tarjeta estará disponible muy pronto. Mientras tanto, envíanos tu pedido por WhatsApp desde el carrito
          y te confirmamos disponibilidad y forma de pago.
        </p>
      )}
    </section>
  );
}
