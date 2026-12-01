# Poradce Životko

Webová kalkulačka pro orientační návrh pojistných částek životního pojištění. Pomáhá poradci připravit podklady na schůzku a vytvořit přehled pro klienta.

## Spuštění

Požadavky: Node.js 20 nebo novější.

```sh
npm install
npm run dev
```

Produkční build a lokální náhled:

```sh
npm run build
npm run preview
```

## Nasazení na Cloudflare

Přihlaste Wrangler ke svému Cloudflare účtu a spusťte:

```sh
npx wrangler login
npm run deploy:cloudflare
```

Příkaz vytvoří produkční build a nasadí Cloudflare Worker.

## Soukromí a upozornění

Karty klientů se ukládají pouze do `localStorage` v aktuálním prohlížeči; aplikace je neposílá na server. Na sdíleném zařízení proto neukládejte citlivé údaje. Výpočty jsou orientační pomůcka, nikoli nabídka pojištění ani finanční doporučení.
