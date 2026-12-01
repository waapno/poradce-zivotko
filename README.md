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

Klientské karty i rozpracované změny se ukládají jako JSON pouze do `localStorage` v prohlížeči; aplikace je neposílá na server. Rozpracované návrhy se ukládají průběžně a zůstávají oddělené od uložených karet, dokud změny nepotvrdíte. Úprava zastaralé karty z jiného okna se odmítne místo tichého přepsání.

V panelu **Klienti** lze data exportovat nebo importovat ve formátu JSON. Import přidává nové karty a nepřepisuje shodná ID ani shodné kontakty. Před změnou seznamu klientů se uchová předchozí verze, kterou lze obnovit. Na sdíleném zařízení proto neukládejte citlivé údaje. Výpočty jsou orientační pomůcka, nikoli nabídka pojištění ani finanční doporučení.
