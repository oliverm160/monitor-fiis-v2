// "É um bom momento para comprar?": compara o preço de hoje com o preço-teto
// (o máximo a pagar para receber o seu DY mínimo) e com o valor patrimonial.
// Funções puras, testadas em momento.test.ts.
import type { Recomendacao } from "./recomendacao";

export type Veredito = "Bom momento" | "Preço justo" | "Aguarde" | "Evite";

export type Momento = {
  veredito: Veredito;
  resumo: string;
  precoTeto: number | null; // máximo a pagar para receber o DY mínimo, se os proventos se mantiverem
  faixaCompra: [number, number] | null; // P/VP de 0,85 a 1,00
  distanciaTetoPct: number | null; // quanto o preço está acima (+) ou abaixo (-) do teto
};

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v: number) => `${Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}%`;

export function avaliarMomento(
  f: { preco: number; vp: number | null; mediaMensal: number },
  rec: Pick<Recomendacao, "acao" | "motivos">,
  dyMinimo: number,
): Momento {
  const precoTeto = f.mediaMensal > 0 && dyMinimo > 0 ? (f.mediaMensal * 12) / (dyMinimo / 100) : null;
  const faixaCompra: [number, number] | null = f.vp ? [f.vp * 0.85, f.vp] : null;
  const distanciaTetoPct = precoTeto ? (f.preco / precoTeto - 1) * 100 : null;
  const base = { precoTeto, faixaCompra, distanciaTetoPct };

  if (rec.acao === "Evitar" || rec.acao === "Revisar") {
    const grave = rec.motivos.find((m) => m.tipo === "grave") ?? rec.motivos.find((m) => m.tipo === "atencao");
    return {
      ...base,
      veredito: "Evite",
      resumo: `Não é hora de comprar, seja qual for o preço${grave ? `: ${grave.texto.charAt(0).toLowerCase()}${grave.texto.slice(1)}` : ""}.`,
    };
  }
  if (precoTeto === null) {
    return { ...base, veredito: "Aguarde", resumo: "Ainda não há proventos suficientes para calcular um preço-teto." };
  }
  if (f.preco > precoTeto) {
    return {
      ...base,
      veredito: "Aguarde",
      resumo: `Hoje o preço está ${pct(distanciaTetoPct!)} acima do teto. Para receber ${dyMinimo.toLocaleString("pt-BR")}% ao ano, a cota precisa cair para ${brl(precoTeto)} ou menos.`,
    };
  }
  const caroPeloVP = f.vp !== null && f.preco > f.vp * 1.05;
  if ((rec.acao === "Comprar" || rec.acao === "Aumentar") && !caroPeloVP) {
    return {
      ...base,
      veredito: "Bom momento",
      resumo: `O preço está ${pct(distanciaTetoPct!)} abaixo do teto de ${brl(precoTeto)} e o fundo passou nos critérios. Bom momento para comprar, de preferência aos poucos.`,
    };
  }
  return {
    ...base,
    veredito: "Preço justo",
    resumo: caroPeloVP
      ? `O preço cabe no seu DY mínimo, mas está acima do valor patrimonial (${brl(f.vp!)}). Não há margem de segurança.`
      : `O preço cabe no seu DY mínimo (teto de ${brl(precoTeto)}), mas o fundo tem pontos de atenção. Leia o relatório antes de comprar.`,
  };
}

/** Dicas gerais de quando comprar, válidas para qualquer FII. */
export const DICAS_GERAIS = [
  "Compre aos poucos, todo mês. Assim você não depende de acertar o melhor dia e o seu preço médio se dilui.",
  "Não compre só para receber o próximo provento: no dia seguinte à data-com, a cota costuma cair mais ou menos o valor pago.",
  "Quedas com o mercado todo (juros subindo, por exemplo) costumam ser oportunidades; quedas só do fundo pedem investigação.",
  "Reinvista os proventos: é isso que faz a renda crescer sozinha ao longo dos anos.",
  "Antes de comprar, leia o último relatório gerencial: vacância, inadimplência, contratos vencendo e dívidas.",
];
