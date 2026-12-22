import type { Db } from './db.ts'
export { semear } from './semente.ts'

/** As tabelas de execução guardam uma cópia do modelo: publicar outra versão não alcança o que já começou. */
export function criarTabelas(db: Db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS setor (id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS pessoa (id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE, setor_id INTEGER NOT NULL REFERENCES setor(id));
CREATE TABLE IF NOT EXISTS folga (dia TEXT PRIMARY KEY CHECK (dia GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'), nome TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS modelo (id INTEGER PRIMARY KEY, nome TEXT NOT NULL UNIQUE, tipo TEXT NOT NULL CHECK (tipo IN ('proprio', 'revenda', 'escala')));
CREATE TABLE IF NOT EXISTS modelo_versao (
  id INTEGER PRIMARY KEY, modelo_id INTEGER NOT NULL REFERENCES modelo(id), numero INTEGER NOT NULL CHECK (numero > 0),
  conteudo TEXT NOT NULL CHECK (json_valid(conteudo)), nota TEXT NOT NULL, por TEXT NOT NULL, criada_em TEXT NOT NULL,
  UNIQUE (modelo_id, numero)
);
CREATE TRIGGER IF NOT EXISTS modelo_versao_fixa BEFORE UPDATE ON modelo_versao BEGIN SELECT RAISE(ABORT, 'versão publicada não muda'); END;
CREATE TRIGGER IF NOT EXISTS modelo_versao_fica BEFORE DELETE ON modelo_versao BEGIN SELECT RAISE(ABORT, 'versão publicada não se apaga'); END;

CREATE TABLE IF NOT EXISTS lancamento (
  id INTEGER PRIMARY KEY, versao_id INTEGER NOT NULL REFERENCES modelo_versao(id), data TEXT NOT NULL,
  situacao TEXT NOT NULL DEFAULT 'ativo' CHECK (situacao IN ('ativo', 'lancado', 'cancelado')),
  criado_em TEXT NOT NULL, encerrado_em TEXT, CHECK ((situacao = 'ativo') = (encerrado_em IS NULL))
);
CREATE INDEX IF NOT EXISTS lancamento_situacao ON lancamento (situacao, data);
CREATE INDEX IF NOT EXISTS lancamento_versao ON lancamento (versao_id);
CREATE TABLE IF NOT EXISTS ficha (
  lancamento_id INTEGER PRIMARY KEY REFERENCES lancamento(id) ON DELETE CASCADE, revisao INTEGER NOT NULL DEFAULT 1,
  nome TEXT NOT NULL CHECK (nome <> ''), sku TEXT NOT NULL, descricao TEXT NOT NULL, gtin TEXT NOT NULL, ncm TEXT NOT NULL,
  pesoG INTEGER CHECK (pesoG > 0), alturaMm INTEGER CHECK (alturaMm > 0), larguraMm INTEGER CHECK (larguraMm > 0), comprimentoMm INTEGER CHECK (comprimentoMm > 0),
  custo INTEGER CHECK (custo >= 0), preco INTEGER CHECK (preco > 0), fotos INTEGER NOT NULL CHECK (fotos >= 0), estoque INTEGER NOT NULL CHECK (estoque >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS ficha_sku ON ficha (sku) WHERE sku <> '';
CREATE UNIQUE INDEX IF NOT EXISTS ficha_gtin ON ficha (gtin) WHERE gtin <> '';
CREATE TABLE IF NOT EXISTS fase (
  lancamento_id INTEGER NOT NULL REFERENCES lancamento(id) ON DELETE CASCADE, chave TEXT NOT NULL, ordem INTEGER NOT NULL,
  nome TEXT NOT NULL, portao TEXT NOT NULL, setor_id INTEGER NOT NULL REFERENCES setor(id), liberada_em TEXT,
  PRIMARY KEY (lancamento_id, chave), UNIQUE (lancamento_id, ordem)
);
CREATE TABLE IF NOT EXISTS tarefa (
  lancamento_id INTEGER NOT NULL, chave TEXT NOT NULL, ordem INTEGER NOT NULL, fase TEXT NOT NULL, nome TEXT NOT NULL,
  setor_id INTEGER NOT NULL REFERENCES setor(id), dias INTEGER NOT NULL CHECK (dias BETWEEN 1 AND 90),
  regra TEXT NOT NULL CHECK (json_valid(regra)), estado TEXT NOT NULL CHECK (estado IN ('pendente', 'andamento', 'feita', 'dispensada')),
  iniciada_em TEXT, concluida_em TEXT, automatica INTEGER NOT NULL DEFAULT 0 CHECK (automatica IN (0, 1)), motivo TEXT,
  PRIMARY KEY (lancamento_id, chave), FOREIGN KEY (lancamento_id, fase) REFERENCES fase(lancamento_id, chave) ON DELETE CASCADE,
  CHECK (estado <> 'andamento' OR iniciada_em IS NOT NULL), CHECK ((estado IN ('feita', 'dispensada')) = (concluida_em IS NOT NULL)),
  CHECK ((estado = 'dispensada') = (motivo IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS dependencia (
  lancamento_id INTEGER NOT NULL, tarefa TEXT NOT NULL, depende_de TEXT NOT NULL CHECK (depende_de <> tarefa),
  PRIMARY KEY (lancamento_id, tarefa, depende_de),
  FOREIGN KEY (lancamento_id, tarefa) REFERENCES tarefa(lancamento_id, chave) ON DELETE CASCADE,
  FOREIGN KEY (lancamento_id, depende_de) REFERENCES tarefa(lancamento_id, chave) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS evento (
  id INTEGER PRIMARY KEY, lancamento_id INTEGER NOT NULL REFERENCES lancamento(id) ON DELETE CASCADE,
  em TEXT NOT NULL, por TEXT NOT NULL, texto TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS evento_lancamento ON evento (lancamento_id, id);
`)
}
