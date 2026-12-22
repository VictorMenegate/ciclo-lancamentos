import { z } from 'zod'
import ptBR from 'zod/v4/locales/pt-BR.js'
import { diaValido } from '../core/calendario.ts'
import { gtinValido } from '../core/regras.ts'
import { CAMPOS, type Campo } from '../core/tipos.ts'

z.config(ptBR())

const texto = (max: number) => z.string().trim().min(1, 'preencha').max(max)
const chave = z.string().regex(/^[a-z0-9-]{1,40}$/, 'use letras minúsculas, números e hífen')
export const zDia = z.string().refine(diaValido, 'data inválida')
export const zPor = z.object({ por: texto(60) })
export const zId = z.coerce.number().int().positive()

export const zNovo = zPor.extend({ nome: texto(80), sku: z.string().trim().max(30).default(''), modeloId: zId, data: zDia })
export const zData = zPor.extend({ data: zDia, motivo: texto(200) })
export const zMotivo = zPor.extend({ motivo: texto(200) })
export const zAcao = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.enum(['iniciar', 'concluir', 'reabrir']), chave, por: texto(60) }),
  z.object({ tipo: z.literal('dispensar'), chave, motivo: texto(200), por: texto(60) }),
  z.object({ tipo: z.enum(['liberar', 'fechar']), fase: chave, por: texto(60) }),
])
export const zDuracao = zPor.extend({ dias: z.number().int().min(1).max(90) })

const medida = z.number().int().positive().max(1_000_000).nullable()
const centavos = z.number().int().max(100_000_000)
export const zFicha = z.object({
  nome: texto(80), sku: z.string().trim().max(30), descricao: z.string().trim().max(5000),
  gtin: z.string().trim().refine((g) => !g || gtinValido(g), 'dígito verificador não confere'),
  ncm: z.string().trim().refine((n) => !n || /^\d{8}$/.test(n), 'são 8 números'),
  pesoG: medida, alturaMm: medida, larguraMm: medida, comprimentoMm: medida,
  custo: centavos.nonnegative().nullable(), preco: centavos.positive().nullable(),
  fotos: z.number().int().min(0).max(100), estoque: z.number().int().min(0).max(1_000_000),
})
export const zSalvarFicha = zPor.extend({ revisao: zId, ficha: zFicha })

const condicao = z.object({ campo: z.enum(Object.keys(CAMPOS) as [Campo, ...Campo[]]), minimo: z.number().int().min(1).max(100_000_000).optional() })
export const zConteudo = z.object({
  fases: z.array(z.object({ chave, nome: texto(40), portao: texto(40), setor: zId })).max(8),
  itens: z.array(z.object({
    chave, nome: texto(60), fase: chave, setor: zId, dias: z.number().int().min(1).max(90), deps: z.array(chave).max(80), regra: z.array(condicao).max(14),
  })).max(80),
})
export const zPublicar = zPor.extend({ base: zId, nota: texto(200), conteudo: zConteudo })
export const zNovoModelo = zPor.extend({ nome: texto(40), tipo: z.enum(['proprio', 'revenda', 'escala']), copiarDe: zId })
export const zFolga = z.object({ dia: zDia, nome: texto(40) })
