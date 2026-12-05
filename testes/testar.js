// Abre o app num navegador invisível e confere as funções principais. Dados inventados.
const { chromium } = require("playwright");
const path = require("path");
let falhas = 0;
const ok = (c, m) => { console.log((c ? "ok   " : "FALHA ") + m); if (!c) falhas++; };
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 800 } });
  const erros = []; p.on("pageerror", e => erros.push(e.message));
  await p.goto("file://" + path.resolve(__dirname, "../index.html"));
  const aba = async (h, t) => { await p.click(`a[href="#${h}"]`); await p.waitForFunction(t => document.querySelector("#titulo").textContent === t, t); };
  const txt = async () => (await p.innerText("#view")).replace(/\u00a0/g, " ");
  ok((await p.innerText("#titulo")) === "Resumo", "abre no Resumo");
  // teto
  await p.click(".w.tinta"); await p.fill("[name=m]", "1.000,00"); await p.fill("[name=s]", "250"); await p.click("dialog .primary");
  ok((await txt()).includes("Resta R$ 1.000,00"), "teto do mês aparece");
  // botão "+ Compra" cabe na tela do celular
  await aba("compras","Compras");
  ok(await p.$eval("[data-act=nova-compra]", b => { const r = b.getBoundingClientRect(); return r.right <= innerWidth && b.scrollWidth <= b.clientWidth; }), "botão + Compra cabe na tela");
  // compra
  await p.click("[data-act=nova-compra]");
  await p.fill("[name=nome]", "Sabão em pó"); await p.fill("[name=preco]", "12,50"); await p.fill("[name=qtd]", "2");
  const limp = await p.$eval("[name=cat]", s => [...s.options].find(o => o.text === "Limpeza").value); await p.selectOption("[name=cat]", limp);
  await p.fill("[name=local]", "Atacadão"); await p.click('dialog button[value=outro]');
  ok((await p.inputValue("[name=local]")) === "Atacadão", "salvar e anotar outro mantém o local");
  await p.fill("[name=nome]", "Bombom"); await p.fill("[name=preco]", "8,00"); await p.click('dialog .primary');
  ok((await txt()).includes("R$ 25,00") && (await txt()).includes("R$ 8,00"), "compras e totais (2 × 12,50 = 25,00)");
  // preenchimento automático pelo nome
  await p.click("[data-act=nova-compra]"); await p.fill("[name=nome]", "bombom");
  ok((await p.inputValue("[name=preco]")) === "8,00", "preço sugerido pelo nome");
  await p.click("dialog [data-fechar]");
  // categoria com limite
  await aba("categorias","Categorias"); await p.click("[data-act=nova-cat]");
  await p.fill("[name=nome]", "Padaria"); await p.fill("[name=limite]", "10"); await p.click("dialog .primary");
  ok((await txt()).includes("Padaria"), "categoria nova");
  const lim = await p.$$eval(".row[data-act=edit-cat]", rs => rs.length); ok(lim === 5, "5 categorias");
  // limite em Limpeza -> aviso
  await p.click("text=Limpeza"); await p.fill("[name=limite]", "30"); await p.click("dialog .primary");
  await aba("resumo","Resumo");
  const r = await txt();
  ok(r.includes("Gasto no mês") && r.includes("R$ 33,00") && r.includes("Resta R$ 967,00"), "resumo soma o mês e mostra o que resta");
  ok(r.includes("Limpeza") && r.includes("83% do limite"), "aviso de 80% do limite");
  ok(r.includes("Atacadão"), "por ida ao mercado");
  // lista simples: só o nome; o preço entra na hora de comprar
  await aba("lista","Lista"); await p.fill("#rapido-in", "Arroz"); await p.press("#rapido-in", "Enter");
  await p.fill("#rapido-in", "Feijão"); await p.press("#rapido-in", "Enter");
  ok((await txt()).includes("Arroz") && (await txt()).includes("Feijão"), "lista simples: só o nome, sem categoria nem valor");
  // arrastar para o lado apaga, e dá para desfazer
  await p.fill("#rapido-in", "Sal"); await p.press("#rapido-in", "Enter");
  const cx = await p.$eval(".sw:last-child .row", r => { const b = r.getBoundingClientRect(); return [b.left + 100, b.top + b.height / 2]; });
  await p.mouse.move(cx[0] + 100, cx[1]); await p.mouse.down(); await p.mouse.move(cx[0], cx[1], {steps:6}); await p.mouse.move(cx[0] - 160, cx[1], {steps:6}); await p.mouse.up();
  await p.waitForFunction(() => !document.querySelector("#view").innerText.includes("Sal\n") && !/\bSal\b/.test(document.querySelector("#view").innerText));
  ok(true, "arrastar para o lado apaga");
  await p.click("#toast button"); ok(/\bSal\b/.test(await txt()), "…e desfazer traz de volta");
  await p.click("text=Sal"); await p.click("dialog .danger");
  await p.click('.sw:has-text("Arroz") .tick');
  ok(!(await p.$("dialog[open]")) && /já peguei/i.test(await txt()) && (await p.$('.sw.feito:has-text("Arroz")')), "círculo só marca, sem pedir preço");
  await p.click("[data-act=anotar]"); await p.fill("dialog [name=p0]", "30"); await p.click("dialog .primary");
  ok(!(await txt()).includes("Arroz") && (await txt()).includes("Feijão"), "anotar preço dos marcados tira da lista");
  await p.click("text=Feijão"); await p.click("dialog .danger"); ok((await txt()).includes("Sua lista está vazia"), "excluir item da lista");
  await aba("compras","Compras"); ok((await txt()).includes("Arroz"), "…e vira compra");
  // apagar e desfazer
  await p.click("text=Arroz"); await p.click("dialog .danger"); ok(!(await txt()).includes("Arroz"), "excluir");
  await p.click("#toast button"); ok((await txt()).includes("Arroz"), "desfazer");
  // dados salvos
  await p.reload(); await aba("compras","Compras");
  ok((await txt()).includes("Sabão em pó"), "dados continuam depois de recarregar");
  // histórico de preço e total do mês na hora de anotar
  await p.click("[data-act=nova-compra]"); await p.fill("dialog [name=nome]", "Bombom"); await p.fill("dialog [name=preco]", "9,00");
  ok((await p.innerText("#hist")).replace(/\u00a0/g, " ").includes("Último preço: R$ 8,00"), "mostra o último preço do item");
  ok((await p.innerText("#tot")).replace(/\u00a0/g, " ").includes("R$ 63,00 → R$ 72,00"), "total do mês com a compra em andamento");
  await p.fill("dialog [name=nome]", "Café"); await p.fill("dialog [name=preco]", "5,00");
  const mp = await p.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-10"; });
  await p.fill("dialog [name=data]", mp); await p.click("dialog .primary");
  // lista: sugestões e repetir o mês passado
  await aba("lista","Lista");
  ok(await p.$eval("#dl-sug", d => [...d.options].some(o => o.value === "Bombom")), "sugere itens já comprados");
  await p.click("[data-act=repetir]"); ok((await txt()).includes("Café"), "repetir compras do mês passado");
  ok((await txt()).includes("Último: R$ 5,00"), "item da lista mostra o último preço");
  // quantidade na lista
  await p.fill("#rapido-in", "Leite x6"); await p.press("#rapido-in", "Enter");
  ok((await txt()).includes("×6"), "lista entende \"leite x6\"");
  await p.click('.sw:has-text("Leite") .tick'); await p.click("[data-act=anotar]");
  ok((await p.inputValue("dialog [name=q0]")) === "6", "quantidade da lista vai para a compra");
  await p.click("dialog [data-fechar]"); await p.click('.sw:has-text("Leite") .tick');
  ok(!(await p.$(".sw.feito")), "tocar de novo desmarca");
  // preço por quilo e aviso de outro mês
  await aba("compras","Compras"); await p.click("[data-act=nova-compra]");
  await p.fill("dialog [name=nome]", "Arroz 5kg"); await p.fill("dialog [name=preco]", "30");
  ok((await p.innerText("#kg")).replace(/ /g, " ").includes("R$ 6,00 por kg"), "preço por kg");
  await p.click("dialog .primary");
  await p.click("[data-act=nova-compra]"); await p.fill("dialog [name=nome]", "Arroz 1kg"); await p.fill("dialog [name=preco]", "7");
  ok((await p.innerText("#kg")).replace(/ /g, " ").includes("já pagou R$ 6,00 por kg"), "compara com o melhor preço por kg");
  await p.fill("dialog [name=data]", mp);
  ok((await p.innerText("#tot")).includes("outro mês"), "avisa quando a data é de outro mês");
  await p.click("dialog [data-fechar]");
  // alerta de aumento de preço
  await p.click("[data-act=nova-compra]"); await p.fill("dialog [name=nome]", "Queijo"); await p.fill("dialog [name=preco]", "10"); await p.fill("dialog [name=data]", mp); await p.click("dialog .primary");
  await p.click("[data-act=nova-compra]"); await p.fill("dialog [name=nome]", "Queijo"); await p.fill("dialog [name=preco]", "12"); await p.fill("dialog [name=data]", await p.evaluate(() => new Date().toISOString().slice(0, 10))); await p.click("dialog .primary");
  await aba("resumo","Resumo"); ok((await txt()).includes("Queijo subiu 20%"), "alerta de aumento de preço");
  // mudar a ordem segurando o ≡
  await aba("lista","Lista"); await p.fill("#rapido-in", "Bombom"); await p.press("#rapido-in", "Enter"); await p.fill("#rapido-in", "Queijo"); await p.press("#rapido-in", "Enter");
  const de = await p.$eval('.sw:has-text("Queijo") .alca', a => { const b = a.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
  const para = await p.$eval("#ordem .sw", s => s.getBoundingClientRect().top + 4);
  await p.mouse.move(de[0], de[1]); await p.mouse.down(); await p.mouse.move(de[0], para, {steps:10}); await p.mouse.up();
  ok(await p.evaluate(() => window.__app.S.lista[0].nome === "Queijo"), "arrastar o ≡ muda a ordem");
  await p.reload(); await aba("lista","Lista");
  ok((await p.innerText("#ordem .sw .t")).startsWith("Queijo"), "a ordem fica salva");
  // anotar vários marcados de uma vez
  await p.click('.sw:has-text("Bombom") .tick'); await p.click('.sw:has-text("Queijo") .tick'); await p.click("[data-act=anotar]");
  await p.fill("dialog [name=p0]", "8,50"); await p.fill("dialog [name=p1]", "12,50"); await p.click("dialog .primary");
  ok(!/Bombom|Queijo/.test(await txt()), "anotar vários tira todos da lista");
  // modo mercado
  await p.fill("#rapido-in", "Fubá"); await p.press("#rapido-in", "Enter"); await p.click("[data-act=mercado]");
  ok((await txt()).includes("No carrinho hoje"), "modo mercado mostra o carrinho");
  const nCompras = await p.evaluate(() => window.__app.S.compras.length);
  await p.click('.sw:has-text("Fubá") .tick');
  ok(!(await p.$("dialog[open]")) && (await p.$('.sw.feito:has-text("Fubá")')), "modo mercado: círculo só marca");
  await p.click("[data-act=limpar]");
  ok(!(await txt()).includes("Fubá") && (await p.evaluate(() => window.__app.S.compras.length)) === nCompras, "tirar marcados da lista sem anotar compra");
  await p.click("#toast button"); ok((await txt()).includes("Fubá"), "desfazer volta os marcados");
  await p.click("[data-act=limpar]"); await p.click("[data-act=mercado]");
  // copiar lista
  await p.click("[data-act=copiar]");
  await p.waitForFunction(() => (document.querySelector("#toast") && document.querySelector("#toast").textContent.includes("copiada")) || document.querySelector("dialog[open] textarea"));
  ok(true, "copiar lista responde");
  if (await p.$("dialog[open] textarea")) await p.click("dialog [data-fechar]");
  // resumo: gráfico e lembrete de backup
  await aba("resumo","Resumo"); ok((await p.$$("svg[aria-label='Gasto dos últimos 6 meses']")).length === 1, "gráfico dos últimos 6 meses");
  await p.evaluate(() => localStorage.setItem("meu-mercado-inicio", String(Date.now() - 10 * 86400000))); await p.reload();
  ok((await txt()).includes("ainda não fez backup"), "lembra de fazer backup");
  await p.click("[data-act=ajustes]"); await Promise.all([p.waitForEvent("download"), p.click("[data-x=backup]")]); await p.click("dialog [data-fechar]");
  await p.reload(); ok(!(await txt()).includes("backup"), "depois do backup o lembrete some");
  ok(erros.length === 0, "sem erros no console" + (erros.length ? ": " + erros[0] : ""));
  await p.screenshot({ path: process.env.TELA || "/tmp/tela.png" });
  await b.close();
  console.log(falhas ? falhas + " falha(s)" : "Tudo certo"); process.exit(falhas ? 1 : 0);
})();
