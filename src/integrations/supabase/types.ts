export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      auditoria: {
        Row: {
          acao: string
          created_at: string
          empresa_id: string
          id: string
          modulo: string
          registro_id: string
          tabela: string
          user_id: string | null
          valores_anteriores: Json | null
          valores_posteriores: Json | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          empresa_id: string
          id?: string
          modulo: string
          registro_id: string
          tabela: string
          user_id?: string | null
          valores_anteriores?: Json | null
          valores_posteriores?: Json | null
        }
        Update: {
          acao?: string
          created_at?: string
          empresa_id?: string
          id?: string
          modulo?: string
          registro_id?: string
          tabela?: string
          user_id?: string | null
          valores_anteriores?: Json | null
          valores_posteriores?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "auditoria_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      categorias: {
        Row: {
          categoria_pai_id: string | null
          created_at: string
          descricao: string
          empresa_id: string
          id: string
          nome: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categoria_pai_id?: string | null
          created_at?: string
          descricao?: string
          empresa_id: string
          id?: string
          nome: string
          status?: string
          updated_at?: string
        }
        Update: {
          categoria_pai_id?: string | null
          created_at?: string
          descricao?: string
          empresa_id?: string
          id?: string
          nome?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categorias_categoria_pai_id_empresa_id_fkey"
            columns: ["categoria_pai_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "categorias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      categorias_financeiras: {
        Row: {
          categoria_pai_id: string | null
          created_at: string
          descricao: string
          empresa_id: string
          id: string
          investimento: boolean
          nome: string
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categoria_pai_id?: string | null
          created_at?: string
          descricao?: string
          empresa_id: string
          id?: string
          investimento?: boolean
          nome: string
          status?: string
          tipo: string
          updated_at?: string
        }
        Update: {
          categoria_pai_id?: string | null
          created_at?: string
          descricao?: string
          empresa_id?: string
          id?: string
          investimento?: boolean
          nome?: string
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categorias_financeiras_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categorias_financeiras_pai_fk"
            columns: ["categoria_pai_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      clientes: {
        Row: {
          bairro: string
          cep: string
          cidade: string
          complemento: string
          cpf_cnpj: string
          created_at: string
          dados_fiscais: NonNullable<Json>
          email: string
          empresa_id: string
          endereco: string
          id: string
          inscricao_estadual: string
          nome: string
          nome_fantasia: string
          numero: string
          observacoes: string
          prazo_pagamento: string
          status: string
          telefone: string
          tipo_pessoa: string
          uf: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bairro?: string
          cep?: string
          cidade?: string
          complemento?: string
          cpf_cnpj?: string
          created_at?: string
          dados_fiscais?: NonNullable<Json>
          email?: string
          empresa_id: string
          endereco?: string
          id?: string
          inscricao_estadual?: string
          nome: string
          nome_fantasia?: string
          numero?: string
          observacoes?: string
          prazo_pagamento?: string
          status?: string
          telefone?: string
          tipo_pessoa?: string
          uf?: string
          updated_at?: string
        }
        Update: {
          bairro?: string
          cep?: string
          cidade?: string
          complemento?: string
          cpf_cnpj?: string
          created_at?: string
          dados_fiscais?: NonNullable<Json>
          email?: string
          empresa_id?: string
          endereco?: string
          id?: string
          inscricao_estadual?: string
          nome?: string
          nome_fantasia?: string
          numero?: string
          observacoes?: string
          prazo_pagamento?: string
          status?: string
          telefone?: string
          tipo_pessoa?: string
          uf?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      configuracoes_empresa: {
        Row: {
          atualizado_por: string | null
          cor_principal: string
          created_at: string
          empresa_id: string
          logo_path: string
          nome_sistema: string
          notif_dias_pagar: number
          notif_dias_receber: number
          notif_estoque_minimo: boolean
          notif_inventarios: boolean
          notif_pagar_vencendo: boolean
          notif_pedidos_confirmados: boolean
          notif_receber_vencendo: boolean
          notif_sem_estoque: boolean
          notif_vencidas: boolean
          preco_acima_limite: string
          preco_arredondamento: number
          preco_item_ausente: string
          preco_sem_tabela: string
          rel_cabecalho: string
          rel_formato: string
          rel_linhas: number
          rel_logo: boolean
          rel_periodo: string
          rel_rodape: string
          rel_totais: boolean
          senha_maiuscula: boolean
          senha_minimo: number
          senha_simbolo: boolean
          sessao_inatividade_min: number
          sessao_unica: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          cor_principal?: string
          created_at?: string
          empresa_id: string
          logo_path?: string
          nome_sistema?: string
          notif_dias_pagar?: number
          notif_dias_receber?: number
          notif_estoque_minimo?: boolean
          notif_inventarios?: boolean
          notif_pagar_vencendo?: boolean
          notif_pedidos_confirmados?: boolean
          notif_receber_vencendo?: boolean
          notif_sem_estoque?: boolean
          notif_vencidas?: boolean
          preco_acima_limite?: string
          preco_arredondamento?: number
          preco_item_ausente?: string
          preco_sem_tabela?: string
          rel_cabecalho?: string
          rel_formato?: string
          rel_linhas?: number
          rel_logo?: boolean
          rel_periodo?: string
          rel_rodape?: string
          rel_totais?: boolean
          senha_maiuscula?: boolean
          senha_minimo?: number
          senha_simbolo?: boolean
          sessao_inatividade_min?: number
          sessao_unica?: boolean
          updated_at?: string
        }
        Update: {
          atualizado_por?: string | null
          cor_principal?: string
          created_at?: string
          empresa_id?: string
          logo_path?: string
          nome_sistema?: string
          notif_dias_pagar?: number
          notif_dias_receber?: number
          notif_estoque_minimo?: boolean
          notif_inventarios?: boolean
          notif_pagar_vencendo?: boolean
          notif_pedidos_confirmados?: boolean
          notif_receber_vencendo?: boolean
          notif_sem_estoque?: boolean
          notif_vencidas?: boolean
          preco_acima_limite?: string
          preco_arredondamento?: number
          preco_item_ausente?: string
          preco_sem_tabela?: string
          rel_cabecalho?: string
          rel_formato?: string
          rel_linhas?: number
          rel_logo?: boolean
          rel_periodo?: string
          rel_rodape?: string
          rel_totais?: boolean
          senha_maiuscula?: boolean
          senha_minimo?: number
          senha_simbolo?: boolean
          sessao_inatividade_min?: number
          sessao_unica?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "configuracoes_empresa_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      contas_bancarias: {
        Row: {
          agencia: string
          banco: string
          conta: string
          created_at: string
          data_saldo_inicial: string | null
          descricao: string
          digito: string
          empresa_id: string
          id: string
          saldo_inicial: number
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agencia?: string
          banco?: string
          conta?: string
          created_at?: string
          data_saldo_inicial?: string | null
          descricao: string
          digito?: string
          empresa_id: string
          id?: string
          saldo_inicial?: number
          status?: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          agencia?: string
          banco?: string
          conta?: string
          created_at?: string
          data_saldo_inicial?: string | null
          descricao?: string
          digito?: string
          empresa_id?: string
          id?: string
          saldo_inicial?: number
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contas_bancarias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas: {
        Row: {
          cep: string
          cidade: string
          cnpj: string | null
          created_at: string
          email: string
          endereco: string
          id: string
          inscricao_estadual: string
          nome_fantasia: string
          razao_social: string
          status: string
          telefone: string
          uf: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cep?: string
          cidade?: string
          cnpj?: string | null
          created_at?: string
          email?: string
          endereco?: string
          id?: string
          inscricao_estadual?: string
          nome_fantasia?: string
          razao_social: string
          status?: string
          telefone?: string
          uf?: string
          updated_at?: string
        }
        Update: {
          cep?: string
          cidade?: string
          cnpj?: string | null
          created_at?: string
          email?: string
          endereco?: string
          id?: string
          inscricao_estadual?: string
          nome_fantasia?: string
          razao_social?: string
          status?: string
          telefone?: string
          uf?: string
          updated_at?: string
        }
        Relationships: []
      }
      estoque_configuracoes: {
        Row: {
          atualizado_por: string | null
          controle_ativo: boolean
          created_at: string
          empresa_id: string
          estoque_maximo_padrao: number
          estoque_minimo_padrao: number
          permitir_estoque_negativo: boolean
          permitir_movimentacao_manual: boolean
          permitir_transferencia: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          controle_ativo?: boolean
          created_at?: string
          empresa_id: string
          estoque_maximo_padrao?: number
          estoque_minimo_padrao?: number
          permitir_estoque_negativo?: boolean
          permitir_movimentacao_manual?: boolean
          permitir_transferencia?: boolean
          updated_at?: string
        }
        Update: {
          atualizado_por?: string | null
          controle_ativo?: boolean
          created_at?: string
          empresa_id?: string
          estoque_maximo_padrao?: number
          estoque_minimo_padrao?: number
          permitir_estoque_negativo?: boolean
          permitir_movimentacao_manual?: boolean
          permitir_transferencia?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_configuracoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: true
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      estoque_documentos: {
        Row: {
          chave_idempotencia: string | null
          created_at: string
          data_movimento: string
          documento: string
          empresa_id: string
          estornado_em: string | null
          estornado_por: string | null
          estorno_de: string | null
          id: string
          motivo: string
          numero: number
          observacao: string
          origem: string
          origem_id: string | null
          quantidade_itens: number
          tipo: string
          user_id: string | null
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          chave_idempotencia?: string | null
          created_at?: string
          data_movimento?: string
          documento?: string
          empresa_id: string
          estornado_em?: string | null
          estornado_por?: string | null
          estorno_de?: string | null
          id?: string
          motivo?: string
          numero: number
          observacao?: string
          origem: string
          origem_id?: string | null
          quantidade_itens?: number
          tipo: string
          user_id?: string | null
          usuario_nome?: string
        }
        Update: {
          chave_idempotencia?: string | null
          created_at?: string
          data_movimento?: string
          documento?: string
          empresa_id?: string
          estornado_em?: string | null
          estornado_por?: string | null
          estorno_de?: string | null
          id?: string
          motivo?: string
          numero?: number
          observacao?: string
          origem?: string
          origem_id?: string | null
          quantidade_itens?: number
          tipo?: string
          user_id?: string | null
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_documentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_documentos_estornado_por_fk"
            columns: ["estornado_por", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_documentos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_documentos_estorno_de_fk"
            columns: ["estorno_de", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_documentos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      estoque_inventario_itens: {
        Row: {
          contado_em: string | null
          contado_por: string | null
          created_at: string
          diferenca: number | null
          empresa_id: string
          id: string
          inventario_id: string
          produto_codigo: string
          produto_descricao: string
          produto_id: string
          quantidade_contada: number | null
          quantidade_sistema: number
          unidade: string
        }
        ComputedFields: never
        Insert: {
          contado_em?: string | null
          contado_por?: string | null
          created_at?: string
          diferenca?: number | null
          empresa_id: string
          id?: string
          inventario_id: string
          produto_codigo?: string
          produto_descricao?: string
          produto_id: string
          quantidade_contada?: number | null
          quantidade_sistema?: number
          unidade?: string
        }
        Update: {
          contado_em?: string | null
          contado_por?: string | null
          created_at?: string
          diferenca?: number | null
          empresa_id?: string
          id?: string
          inventario_id?: string
          produto_codigo?: string
          produto_descricao?: string
          produto_id?: string
          quantidade_contada?: number | null
          quantidade_sistema?: number
          unidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_inventario_itens_inventario_fk"
            columns: ["inventario_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_inventarios"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_inventario_itens_produto_fk"
            columns: ["produto_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      estoque_inventarios: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          aprovado_por_nome: string
          cancelado_em: string | null
          cancelado_por: string | null
          cancelado_por_nome: string
          created_at: string
          documento_id: string | null
          empresa_id: string
          id: string
          iniciado_em: string
          iniciado_por: string | null
          iniciado_por_nome: string
          local_id: string
          local_nome: string
          numero: number
          observacao: string
          quantidade_itens: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          aprovado_por_nome?: string
          cancelado_em?: string | null
          cancelado_por?: string | null
          cancelado_por_nome?: string
          created_at?: string
          documento_id?: string | null
          empresa_id: string
          id?: string
          iniciado_em?: string
          iniciado_por?: string | null
          iniciado_por_nome?: string
          local_id: string
          local_nome?: string
          numero: number
          observacao?: string
          quantidade_itens?: number
          status?: string
          updated_at?: string
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          aprovado_por_nome?: string
          cancelado_em?: string | null
          cancelado_por?: string | null
          cancelado_por_nome?: string
          created_at?: string
          documento_id?: string | null
          empresa_id?: string
          id?: string
          iniciado_em?: string
          iniciado_por?: string | null
          iniciado_por_nome?: string
          local_id?: string
          local_nome?: string
          numero?: number
          observacao?: string
          quantidade_itens?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_inventarios_documento_fk"
            columns: ["documento_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_documentos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_inventarios_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_inventarios_local_fk"
            columns: ["local_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_locais"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      estoque_locais: {
        Row: {
          created_at: string
          descricao: string
          empresa_id: string
          id: string
          nome: string
          padrao: boolean
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string
          empresa_id: string
          id?: string
          nome: string
          padrao?: boolean
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          empresa_id?: string
          id?: string
          nome?: string
          padrao?: boolean
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_locais_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      estoque_movimentacoes: {
        Row: {
          created_at: string
          custo_medio: number
          custo_unitario: number
          data_movimento: string
          documento: string
          documento_id: string
          documento_numero: number
          empresa_id: string
          id: string
          local_id: string
          local_nome: string
          ordem: number
          origem: string
          pedido_item_id: string | null
          produto_codigo: string
          produto_descricao: string
          produto_id: string
          quantidade: number
          saldo_local: number
          saldo_produto: number
          sentido: number
          sequencia: number
          tipo: string
          unidade: string
          user_id: string | null
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custo_medio?: number
          custo_unitario?: number
          data_movimento: string
          documento?: string
          documento_id: string
          documento_numero: number
          empresa_id: string
          id?: string
          local_id: string
          local_nome?: string
          ordem?: never
          origem: string
          pedido_item_id?: string | null
          produto_codigo?: string
          produto_descricao?: string
          produto_id: string
          quantidade: number
          saldo_local: number
          saldo_produto: number
          sentido: number
          sequencia: number
          tipo: string
          unidade?: string
          user_id?: string | null
          usuario_nome?: string
        }
        Update: {
          created_at?: string
          custo_medio?: number
          custo_unitario?: number
          data_movimento?: string
          documento?: string
          documento_id?: string
          documento_numero?: number
          empresa_id?: string
          id?: string
          local_id?: string
          local_nome?: string
          ordem?: never
          origem?: string
          pedido_item_id?: string | null
          produto_codigo?: string
          produto_descricao?: string
          produto_id?: string
          quantidade?: number
          saldo_local?: number
          saldo_produto?: number
          sentido?: number
          sequencia?: number
          tipo?: string
          unidade?: string
          user_id?: string | null
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_movimentacoes_documento_fk"
            columns: ["documento_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_documentos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_movimentacoes_local_fk"
            columns: ["local_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_locais"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_movimentacoes_pedido_item_id_fkey"
            columns: ["pedido_item_id"]
            isOneToOne: false
            referencedRelation: "pedido_itens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_movimentacoes_produto_fk"
            columns: ["produto_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      estoque_produtos: {
        Row: {
          custo_medio: number
          empresa_id: string
          produto_id: string
          quantidade: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          custo_medio?: number
          empresa_id: string
          produto_id: string
          quantidade?: number
          updated_at?: string
        }
        Update: {
          custo_medio?: number
          empresa_id?: string
          produto_id?: string
          quantidade?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_produtos_produto_fk"
            columns: ["produto_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      estoque_saldos: {
        Row: {
          empresa_id: string
          local_id: string
          produto_id: string
          quantidade: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          empresa_id: string
          local_id: string
          produto_id: string
          quantidade?: number
          updated_at?: string
        }
        Update: {
          empresa_id?: string
          local_id?: string
          produto_id?: string
          quantidade?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_saldos_local_fk"
            columns: ["local_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_locais"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_saldos_produto_fk"
            columns: ["produto_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      estoque_transferencia_itens: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          produto_codigo: string
          produto_descricao: string
          produto_id: string
          quantidade: number
          sequencia: number
          transferencia_id: string
          unidade: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          produto_codigo?: string
          produto_descricao?: string
          produto_id: string
          quantidade: number
          sequencia: number
          transferencia_id: string
          unidade?: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          produto_codigo?: string
          produto_descricao?: string
          produto_id?: string
          quantidade?: number
          sequencia?: number
          transferencia_id?: string
          unidade?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_transferencia_itens_produto_fk"
            columns: ["produto_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_transferencia_itens_transferencia_fk"
            columns: ["transferencia_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_transferencias"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      estoque_transferencias: {
        Row: {
          cancelado_em: string | null
          cancelado_por: string | null
          created_at: string
          criado_por: string | null
          criado_por_nome: string
          data_transferencia: string
          documento_id: string | null
          efetivado_em: string | null
          efetivado_por: string | null
          efetivado_por_nome: string
          empresa_id: string
          id: string
          local_destino_id: string
          local_destino_nome: string
          local_origem_id: string
          local_origem_nome: string
          numero: number
          observacao: string
          quantidade_itens: number
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancelado_em?: string | null
          cancelado_por?: string | null
          created_at?: string
          criado_por?: string | null
          criado_por_nome?: string
          data_transferencia?: string
          documento_id?: string | null
          efetivado_em?: string | null
          efetivado_por?: string | null
          efetivado_por_nome?: string
          empresa_id: string
          id?: string
          local_destino_id: string
          local_destino_nome?: string
          local_origem_id: string
          local_origem_nome?: string
          numero: number
          observacao?: string
          quantidade_itens?: number
          status?: string
          updated_at?: string
        }
        Update: {
          cancelado_em?: string | null
          cancelado_por?: string | null
          created_at?: string
          criado_por?: string | null
          criado_por_nome?: string
          data_transferencia?: string
          documento_id?: string | null
          efetivado_em?: string | null
          efetivado_por?: string | null
          efetivado_por_nome?: string
          empresa_id?: string
          id?: string
          local_destino_id?: string
          local_destino_nome?: string
          local_origem_id?: string
          local_origem_nome?: string
          numero?: number
          observacao?: string
          quantidade_itens?: number
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "estoque_transferencias_destino_fk"
            columns: ["local_destino_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_locais"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_transferencias_documento_fk"
            columns: ["documento_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_documentos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "estoque_transferencias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "estoque_transferencias_origem_fk"
            columns: ["local_origem_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "estoque_locais"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      extrato_conciliacoes: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          lancamento_id: string
          movimento_id: string
          user_id: string | null
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          lancamento_id: string
          movimento_id: string
          user_id?: string | null
          usuario_nome?: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          lancamento_id?: string
          movimento_id?: string
          user_id?: string | null
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "extrato_conciliacoes_lancamento_fk"
            columns: ["lancamento_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "extrato_lancamentos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "extrato_conciliacoes_movimento_id_fkey"
            columns: ["movimento_id"]
            isOneToOne: true
            referencedRelation: "financeiro_movimentos"
            referencedColumns: ["id"]
          },
        ]
      }
      extrato_importacoes: {
        Row: {
          arquivo_nome: string
          chave_idempotencia: string
          conta_bancaria_id: string
          conta_nome: string
          created_at: string
          empresa_id: string
          id: string
          numero: number
          periodo_fim: string | null
          periodo_inicio: string | null
          quantidade_duplicados: number
          quantidade_lancamentos: number
          total_entradas: number
          total_saidas: number
          user_id: string | null
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          arquivo_nome?: string
          chave_idempotencia: string
          conta_bancaria_id: string
          conta_nome?: string
          created_at?: string
          empresa_id: string
          id?: string
          numero: number
          periodo_fim?: string | null
          periodo_inicio?: string | null
          quantidade_duplicados?: number
          quantidade_lancamentos?: number
          total_entradas?: number
          total_saidas?: number
          user_id?: string | null
          usuario_nome?: string
        }
        Update: {
          arquivo_nome?: string
          chave_idempotencia?: string
          conta_bancaria_id?: string
          conta_nome?: string
          created_at?: string
          empresa_id?: string
          id?: string
          numero?: number
          periodo_fim?: string | null
          periodo_inicio?: string | null
          quantidade_duplicados?: number
          quantidade_lancamentos?: number
          total_entradas?: number
          total_saidas?: number
          user_id?: string | null
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "extrato_importacoes_conta_fk"
            columns: ["conta_bancaria_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "extrato_importacoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      extrato_lancamentos: {
        Row: {
          conciliado_em: string | null
          conciliado_por: string | null
          conciliado_por_nome: string
          conta_bancaria_id: string
          created_at: string
          data_lancamento: string
          descricao: string
          documento: string
          empresa_id: string
          id: string
          importacao_id: string
          impressao: string
          linha: number
          sentido: number
          status: string
          updated_at: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          conciliado_em?: string | null
          conciliado_por?: string | null
          conciliado_por_nome?: string
          conta_bancaria_id: string
          created_at?: string
          data_lancamento: string
          descricao?: string
          documento?: string
          empresa_id: string
          id?: string
          importacao_id: string
          impressao: string
          linha: number
          sentido: number
          status?: string
          updated_at?: string
          valor: number
        }
        Update: {
          conciliado_em?: string | null
          conciliado_por?: string | null
          conciliado_por_nome?: string
          conta_bancaria_id?: string
          created_at?: string
          data_lancamento?: string
          descricao?: string
          documento?: string
          empresa_id?: string
          id?: string
          importacao_id?: string
          impressao?: string
          linha?: number
          sentido?: number
          status?: string
          updated_at?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "extrato_lancamentos_conta_fk"
            columns: ["conta_bancaria_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "extrato_lancamentos_importacao_fk"
            columns: ["importacao_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "extrato_importacoes"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      financeiro_baixas: {
        Row: {
          chave_idempotencia: string
          conta_bancaria_id: string
          conta_nome: string
          created_at: string
          data_baixa: string
          desconto: number
          empresa_id: string
          estornada_em: string | null
          estornada_por: string | null
          estornada_por_nome: string
          forma_pagamento_id: string | null
          forma_pagamento_nome: string
          id: string
          juros: number
          motivo_estorno: string
          multa: number
          numero: number
          observacao: string
          parceiro_nome: string
          parcela_id: string
          parcela_numero: number
          tipo: string
          titulo_id: string
          titulo_numero: number
          user_id: string | null
          usuario_nome: string
          valor: number
          valor_movimento: number | null
        }
        ComputedFields: never
        Insert: {
          chave_idempotencia: string
          conta_bancaria_id: string
          conta_nome?: string
          created_at?: string
          data_baixa: string
          desconto?: number
          empresa_id: string
          estornada_em?: string | null
          estornada_por?: string | null
          estornada_por_nome?: string
          forma_pagamento_id?: string | null
          forma_pagamento_nome?: string
          id?: string
          juros?: number
          motivo_estorno?: string
          multa?: number
          numero: number
          observacao?: string
          parceiro_nome?: string
          parcela_id: string
          parcela_numero: number
          tipo: string
          titulo_id: string
          titulo_numero: number
          user_id?: string | null
          usuario_nome?: string
          valor: number
          valor_movimento?: never
        }
        Update: {
          chave_idempotencia?: string
          conta_bancaria_id?: string
          conta_nome?: string
          created_at?: string
          data_baixa?: string
          desconto?: number
          empresa_id?: string
          estornada_em?: string | null
          estornada_por?: string | null
          estornada_por_nome?: string
          forma_pagamento_id?: string | null
          forma_pagamento_nome?: string
          id?: string
          juros?: number
          motivo_estorno?: string
          multa?: number
          numero?: number
          observacao?: string
          parceiro_nome?: string
          parcela_id?: string
          parcela_numero?: number
          tipo?: string
          titulo_id?: string
          titulo_numero?: number
          user_id?: string | null
          usuario_nome?: string
          valor?: number
          valor_movimento?: never
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_baixas_conta_fk"
            columns: ["conta_bancaria_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_baixas_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financeiro_baixas_forma_fk"
            columns: ["forma_pagamento_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "formas_pagamento"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_baixas_parcela_fk"
            columns: ["parcela_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "financeiro_parcelas"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_baixas_titulo_fk"
            columns: ["titulo_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "financeiro_titulos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      financeiro_configuracoes: {
        Row: {
          atualizado_por: string | null
          categoria_padrao_id: string | null
          conta_padrao_id: string | null
          created_at: string
          empresa_id: string
          juros_padrao: number
          multa_padrao: number
          permitir_alterar_vencimento: boolean
          permitir_baixa_parcial: boolean
          permitir_desconto: boolean
          permitir_juros: boolean
          permitir_multa: boolean
          tipo: string
          tolerancia: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          categoria_padrao_id?: string | null
          conta_padrao_id?: string | null
          created_at?: string
          empresa_id: string
          juros_padrao?: number
          multa_padrao?: number
          permitir_alterar_vencimento?: boolean
          permitir_baixa_parcial?: boolean
          permitir_desconto?: boolean
          permitir_juros?: boolean
          permitir_multa?: boolean
          tipo: string
          tolerancia?: number
          updated_at?: string
        }
        Update: {
          atualizado_por?: string | null
          categoria_padrao_id?: string | null
          conta_padrao_id?: string | null
          created_at?: string
          empresa_id?: string
          juros_padrao?: number
          multa_padrao?: number
          permitir_alterar_vencimento?: boolean
          permitir_baixa_parcial?: boolean
          permitir_desconto?: boolean
          permitir_juros?: boolean
          permitir_multa?: boolean
          tipo?: string
          tolerancia?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_configuracoes_categoria_padrao_id_empresa_id_fkey"
            columns: ["categoria_padrao_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_configuracoes_conta_padrao_id_empresa_id_fkey"
            columns: ["conta_padrao_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_configuracoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      financeiro_movimentos: {
        Row: {
          baixa_id: string | null
          categoria_id: string | null
          conta_bancaria_id: string
          created_at: string
          data_movimento: string
          descricao: string
          empresa_id: string
          estorno_de: string | null
          id: string
          ordem: number
          origem: string
          sentido: number
          transferencia_id: string | null
          user_id: string | null
          usuario_nome: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          baixa_id?: string | null
          categoria_id?: string | null
          conta_bancaria_id: string
          created_at?: string
          data_movimento: string
          descricao?: string
          empresa_id: string
          estorno_de?: string | null
          id?: string
          ordem?: never
          origem: string
          sentido: number
          transferencia_id?: string | null
          user_id?: string | null
          usuario_nome?: string
          valor: number
        }
        Update: {
          baixa_id?: string | null
          categoria_id?: string | null
          conta_bancaria_id?: string
          created_at?: string
          data_movimento?: string
          descricao?: string
          empresa_id?: string
          estorno_de?: string | null
          id?: string
          ordem?: never
          origem?: string
          sentido?: number
          transferencia_id?: string | null
          user_id?: string | null
          usuario_nome?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_movimentos_baixa_fk"
            columns: ["baixa_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "financeiro_baixas"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_movimentos_categoria_fk"
            columns: ["categoria_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_movimentos_conta_fk"
            columns: ["conta_bancaria_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_movimentos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financeiro_movimentos_estorno_de_fkey"
            columns: ["estorno_de"]
            isOneToOne: false
            referencedRelation: "financeiro_movimentos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financeiro_movimentos_transferencia_fk"
            columns: ["transferencia_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "financeiro_transferencias"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      financeiro_parcelas: {
        Row: {
          created_at: string
          desconto: number
          empresa_id: string
          forma_pagamento_id: string | null
          forma_pagamento_nome: string
          id: string
          juros: number
          multa: number
          numero: number
          pedido_parcela_id: string | null
          saldo: number | null
          status: string
          tipo: string
          titulo_id: string
          updated_at: string
          valor_atualizado: number | null
          valor_baixado: number
          valor_original: number
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          desconto?: number
          empresa_id: string
          forma_pagamento_id?: string | null
          forma_pagamento_nome?: string
          id?: string
          juros?: number
          multa?: number
          numero: number
          pedido_parcela_id?: string | null
          saldo?: never
          status?: string
          tipo: string
          titulo_id: string
          updated_at?: string
          valor_atualizado?: never
          valor_baixado?: number
          valor_original: number
          vencimento: string
        }
        Update: {
          created_at?: string
          desconto?: number
          empresa_id?: string
          forma_pagamento_id?: string | null
          forma_pagamento_nome?: string
          id?: string
          juros?: number
          multa?: number
          numero?: number
          pedido_parcela_id?: string | null
          saldo?: never
          status?: string
          tipo?: string
          titulo_id?: string
          updated_at?: string
          valor_atualizado?: never
          valor_baixado?: number
          valor_original?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_parcelas_forma_fk"
            columns: ["forma_pagamento_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "formas_pagamento"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_parcelas_pedido_parcela_id_fkey"
            columns: ["pedido_parcela_id"]
            isOneToOne: false
            referencedRelation: "pedido_parcelas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financeiro_parcelas_titulo_fk"
            columns: ["titulo_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "financeiro_titulos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      financeiro_titulos: {
        Row: {
          atualizado_por: string | null
          cancelado_em: string | null
          cancelado_por: string | null
          categoria_id: string | null
          cliente_id: string | null
          created_at: string
          criado_por: string | null
          criado_por_nome: string
          data_emissao: string
          desconto: number
          descricao: string
          documento: string
          empresa_id: string
          fornecedor_id: string | null
          id: string
          juros: number
          motivo_cancelamento: string
          multa: number
          numero: number
          observacoes: string
          origem: string
          origem_id: string | null
          parceiro_documento: string
          parceiro_nome: string
          quantidade_parcelas: number
          saldo: number | null
          status: string
          tipo: string
          updated_at: string
          valor_atualizado: number | null
          valor_baixado: number
          valor_original: number
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          cancelado_em?: string | null
          cancelado_por?: string | null
          categoria_id?: string | null
          cliente_id?: string | null
          created_at?: string
          criado_por?: string | null
          criado_por_nome?: string
          data_emissao: string
          desconto?: number
          descricao: string
          documento?: string
          empresa_id: string
          fornecedor_id?: string | null
          id?: string
          juros?: number
          motivo_cancelamento?: string
          multa?: number
          numero: number
          observacoes?: string
          origem?: string
          origem_id?: string | null
          parceiro_documento?: string
          parceiro_nome?: string
          quantidade_parcelas: number
          saldo?: never
          status?: string
          tipo: string
          updated_at?: string
          valor_atualizado?: never
          valor_baixado?: number
          valor_original: number
        }
        Update: {
          atualizado_por?: string | null
          cancelado_em?: string | null
          cancelado_por?: string | null
          categoria_id?: string | null
          cliente_id?: string | null
          created_at?: string
          criado_por?: string | null
          criado_por_nome?: string
          data_emissao?: string
          desconto?: number
          descricao?: string
          documento?: string
          empresa_id?: string
          fornecedor_id?: string | null
          id?: string
          juros?: number
          motivo_cancelamento?: string
          multa?: number
          numero?: number
          observacoes?: string
          origem?: string
          origem_id?: string | null
          parceiro_documento?: string
          parceiro_nome?: string
          quantidade_parcelas?: number
          saldo?: never
          status?: string
          tipo?: string
          updated_at?: string
          valor_atualizado?: never
          valor_baixado?: number
          valor_original?: number
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_titulos_categoria_fk"
            columns: ["categoria_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_titulos_cliente_fk"
            columns: ["cliente_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_titulos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financeiro_titulos_fornecedor_fk"
            columns: ["fornecedor_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_titulos_pedido_fk"
            columns: ["origem_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      financeiro_transferencias: {
        Row: {
          categoria_id: string | null
          chave_idempotencia: string
          conta_destino_id: string
          conta_destino_nome: string
          conta_origem_id: string
          conta_origem_nome: string
          created_at: string
          data_transferencia: string
          descricao: string
          empresa_id: string
          estornada_em: string | null
          estornada_por: string | null
          estornada_por_nome: string
          id: string
          motivo_estorno: string
          numero: number
          user_id: string | null
          usuario_nome: string
          valor: number
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          chave_idempotencia: string
          conta_destino_id: string
          conta_destino_nome?: string
          conta_origem_id: string
          conta_origem_nome?: string
          created_at?: string
          data_transferencia: string
          descricao?: string
          empresa_id: string
          estornada_em?: string | null
          estornada_por?: string | null
          estornada_por_nome?: string
          id?: string
          motivo_estorno?: string
          numero: number
          user_id?: string | null
          usuario_nome?: string
          valor: number
        }
        Update: {
          categoria_id?: string | null
          chave_idempotencia?: string
          conta_destino_id?: string
          conta_destino_nome?: string
          conta_origem_id?: string
          conta_origem_nome?: string
          created_at?: string
          data_transferencia?: string
          descricao?: string
          empresa_id?: string
          estornada_em?: string | null
          estornada_por?: string | null
          estornada_por_nome?: string
          id?: string
          motivo_estorno?: string
          numero?: number
          user_id?: string | null
          usuario_nome?: string
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "financeiro_transferencias_categoria_fk"
            columns: ["categoria_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "categorias_financeiras"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_transferencias_destino_fk"
            columns: ["conta_destino_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "financeiro_transferencias_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financeiro_transferencias_origem_fk"
            columns: ["conta_origem_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "contas_bancarias"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      formas_pagamento: {
        Row: {
          created_at: string
          empresa_id: string
          gera_movimento_financeiro: boolean
          id: string
          nome: string
          status: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          gera_movimento_financeiro?: boolean
          id?: string
          nome: string
          status?: string
          tipo?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          gera_movimento_financeiro?: boolean
          id?: string
          nome?: string
          status?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "formas_pagamento_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      fornecedores: {
        Row: {
          bairro: string
          cep: string
          cidade: string
          complemento: string
          cpf_cnpj: string
          created_at: string
          dados_fiscais: NonNullable<Json>
          email: string
          empresa_id: string
          endereco: string
          id: string
          inscricao_estadual: string
          nome: string
          nome_fantasia: string
          numero: string
          observacoes: string
          status: string
          telefone: string
          tipo_pessoa: string
          uf: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bairro?: string
          cep?: string
          cidade?: string
          complemento?: string
          cpf_cnpj?: string
          created_at?: string
          dados_fiscais?: NonNullable<Json>
          email?: string
          empresa_id: string
          endereco?: string
          id?: string
          inscricao_estadual?: string
          nome: string
          nome_fantasia?: string
          numero?: string
          observacoes?: string
          status?: string
          telefone?: string
          tipo_pessoa?: string
          uf?: string
          updated_at?: string
        }
        Update: {
          bairro?: string
          cep?: string
          cidade?: string
          complemento?: string
          cpf_cnpj?: string
          created_at?: string
          dados_fiscais?: NonNullable<Json>
          email?: string
          empresa_id?: string
          endereco?: string
          id?: string
          inscricao_estadual?: string
          nome?: string
          nome_fantasia?: string
          numero?: string
          observacoes?: string
          status?: string
          telefone?: string
          tipo_pessoa?: string
          uf?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fornecedores_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_configuracoes: {
        Row: {
          atualizado_por: string | null
          created_at: string
          digitos: number
          empresa_id: string
          numero_inicial: number
          observacoes_padrao: string
          permitir_acrescimo: boolean
          permitir_cancelar_concluido: boolean
          permitir_desconto: boolean
          permitir_reabrir: boolean
          prefixo: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          created_at?: string
          digitos?: number
          empresa_id: string
          numero_inicial?: number
          observacoes_padrao?: string
          permitir_acrescimo?: boolean
          permitir_cancelar_concluido?: boolean
          permitir_desconto?: boolean
          permitir_reabrir?: boolean
          prefixo?: string
          tipo: string
          updated_at?: string
        }
        Update: {
          atualizado_por?: string | null
          created_at?: string
          digitos?: number
          empresa_id?: string
          numero_inicial?: number
          observacoes_padrao?: string
          permitir_acrescimo?: boolean
          permitir_cancelar_concluido?: boolean
          permitir_desconto?: boolean
          permitir_reabrir?: boolean
          prefixo?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedido_configuracoes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      pedido_historico: {
        Row: {
          created_at: string
          detalhes: NonNullable<Json>
          empresa_id: string
          evento: string
          id: string
          motivo: string
          pedido_id: string
          status_anterior: string | null
          status_novo: string
          user_id: string | null
          usuario_nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detalhes?: NonNullable<Json>
          empresa_id: string
          evento: string
          id?: string
          motivo?: string
          pedido_id: string
          status_anterior?: string | null
          status_novo: string
          user_id?: string | null
          usuario_nome?: string
        }
        Update: {
          created_at?: string
          detalhes?: NonNullable<Json>
          empresa_id?: string
          evento?: string
          id?: string
          motivo?: string
          pedido_id?: string
          status_anterior?: string | null
          status_novo?: string
          user_id?: string | null
          usuario_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedido_historico_pedido_fk"
            columns: ["pedido_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      pedido_itens: {
        Row: {
          acrescimo: number
          created_at: string
          desconto: number
          empresa_id: string
          faixa_quantidade: number | null
          id: string
          pedido_id: string
          preco_alterado_por: string | null
          preco_alterado_por_nome: string
          preco_aplicado_em: string | null
          preco_justificativa: string
          preco_origem: string
          preco_tabela: number | null
          preco_unitario: number
          produto_codigo: string
          produto_descricao: string
          produto_id: string
          quantidade: number
          sequencia: number
          subtotal: number
          tabela_preco_id: string | null
          tabela_preco_nome: string
          unidade: string
          unidade_medida_id: string | null
        }
        ComputedFields: never
        Insert: {
          acrescimo?: number
          created_at?: string
          desconto?: number
          empresa_id: string
          faixa_quantidade?: number | null
          id?: string
          pedido_id: string
          preco_alterado_por?: string | null
          preco_alterado_por_nome?: string
          preco_aplicado_em?: string | null
          preco_justificativa?: string
          preco_origem?: string
          preco_tabela?: number | null
          preco_unitario: number
          produto_codigo?: string
          produto_descricao: string
          produto_id: string
          quantidade: number
          sequencia: number
          subtotal: number
          tabela_preco_id?: string | null
          tabela_preco_nome?: string
          unidade?: string
          unidade_medida_id?: string | null
        }
        Update: {
          acrescimo?: number
          created_at?: string
          desconto?: number
          empresa_id?: string
          faixa_quantidade?: number | null
          id?: string
          pedido_id?: string
          preco_alterado_por?: string | null
          preco_alterado_por_nome?: string
          preco_aplicado_em?: string | null
          preco_justificativa?: string
          preco_origem?: string
          preco_tabela?: number | null
          preco_unitario?: number
          produto_codigo?: string
          produto_descricao?: string
          produto_id?: string
          quantidade?: number
          sequencia?: number
          subtotal?: number
          tabela_preco_id?: string | null
          tabela_preco_nome?: string
          unidade?: string
          unidade_medida_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pedido_itens_pedido_fk"
            columns: ["pedido_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "pedido_itens_produto_fk"
            columns: ["produto_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "pedido_itens_tabela_preco_fkey"
            columns: ["tabela_preco_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "tabelas_precos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "pedido_itens_unidade_fk"
            columns: ["unidade_medida_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "unidades_medida"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      pedido_parcelas: {
        Row: {
          created_at: string
          empresa_id: string
          forma_pagamento_id: string | null
          forma_pagamento_nome: string
          id: string
          numero: number
          pedido_id: string
          valor: number
          vencimento: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          forma_pagamento_id?: string | null
          forma_pagamento_nome?: string
          id?: string
          numero: number
          pedido_id: string
          valor: number
          vencimento: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          forma_pagamento_id?: string | null
          forma_pagamento_nome?: string
          id?: string
          numero?: number
          pedido_id?: string
          valor?: number
          vencimento?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedido_parcelas_forma_fk"
            columns: ["forma_pagamento_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "formas_pagamento"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "pedido_parcelas_pedido_fk"
            columns: ["pedido_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "pedidos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      pedidos: {
        Row: {
          acrescimo: number
          atualizado_por: string | null
          autorizacao_percentual: number | null
          autorizacao_status: string
          autorizado_em: string | null
          autorizado_por: string | null
          autorizado_por_nome: string
          cancelado_em: string | null
          cancelado_por: string | null
          chave_idempotencia: string | null
          cliente_id: string | null
          concluido_em: string | null
          concluido_por: string | null
          condicao_pagamento: string
          confirmado_em: string | null
          confirmado_por: string | null
          created_at: string
          criado_por: string | null
          data_pedido: string
          desconto: number
          empresa_id: string
          fornecedor_id: string | null
          id: string
          motivo_cancelamento: string
          numero: number
          observacoes: string
          origem: string
          parceiro_documento: string
          parceiro_nome: string
          previsao_entrega: string | null
          quantidade_itens: number
          status: string
          status_antes_cancelamento: string | null
          tabela_preco_id: string | null
          tipo: string
          updated_at: string
          valor_liquido: number
          valor_total: number
          vendedor_id: string | null
          vendedor_nome: string
          sales_order_row: Json | null
        }
        ComputedFields: "sales_order_row"
        Insert: {
          acrescimo?: number
          atualizado_por?: string | null
          autorizacao_percentual?: number | null
          autorizacao_status?: string
          autorizado_em?: string | null
          autorizado_por?: string | null
          autorizado_por_nome?: string
          cancelado_em?: string | null
          cancelado_por?: string | null
          chave_idempotencia?: string | null
          cliente_id?: string | null
          concluido_em?: string | null
          concluido_por?: string | null
          condicao_pagamento?: string
          confirmado_em?: string | null
          confirmado_por?: string | null
          created_at?: string
          criado_por?: string | null
          data_pedido?: string
          desconto?: number
          empresa_id: string
          fornecedor_id?: string | null
          id?: string
          motivo_cancelamento?: string
          numero: number
          observacoes?: string
          origem?: string
          parceiro_documento?: string
          parceiro_nome?: string
          previsao_entrega?: string | null
          quantidade_itens?: number
          status?: string
          status_antes_cancelamento?: string | null
          tabela_preco_id?: string | null
          tipo: string
          updated_at?: string
          valor_liquido?: number
          valor_total?: number
          vendedor_id?: string | null
          vendedor_nome?: string
        }
        Update: {
          acrescimo?: number
          atualizado_por?: string | null
          autorizacao_percentual?: number | null
          autorizacao_status?: string
          autorizado_em?: string | null
          autorizado_por?: string | null
          autorizado_por_nome?: string
          cancelado_em?: string | null
          cancelado_por?: string | null
          chave_idempotencia?: string | null
          cliente_id?: string | null
          concluido_em?: string | null
          concluido_por?: string | null
          condicao_pagamento?: string
          confirmado_em?: string | null
          confirmado_por?: string | null
          created_at?: string
          criado_por?: string | null
          data_pedido?: string
          desconto?: number
          empresa_id?: string
          fornecedor_id?: string | null
          id?: string
          motivo_cancelamento?: string
          numero?: number
          observacoes?: string
          origem?: string
          parceiro_documento?: string
          parceiro_nome?: string
          previsao_entrega?: string | null
          quantidade_itens?: number
          status?: string
          status_antes_cancelamento?: string | null
          tabela_preco_id?: string | null
          tipo?: string
          updated_at?: string
          valor_liquido?: number
          valor_total?: number
          vendedor_id?: string | null
          vendedor_nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "pedidos_cliente_fk"
            columns: ["cliente_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "pedidos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pedidos_fornecedor_fk"
            columns: ["fornecedor_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "fornecedores"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "pedidos_tabela_preco_fkey"
            columns: ["tabela_preco_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "tabelas_precos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      perfil_permissoes: {
        Row: {
          created_at: string
          perfil_id: string
          permissao_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          perfil_id: string
          permissao_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          perfil_id?: string
          permissao_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "perfil_permissoes_perfil_id_fkey"
            columns: ["perfil_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "perfil_permissoes_permissao_id_fkey"
            columns: ["permissao_id"]
            isOneToOne: false
            referencedRelation: "permissoes"
            referencedColumns: ["id"]
          },
        ]
      }
      perfis: {
        Row: {
          created_at: string
          descricao: string
          empresa_id: string
          id: string
          limite_desconto: number | null
          nome: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string
          empresa_id: string
          id?: string
          limite_desconto?: number | null
          nome: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          empresa_id?: string
          id?: string
          limite_desconto?: number | null
          nome?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "perfis_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      permissoes: {
        Row: {
          acao: string
          created_at: string
          disponivel: boolean
          id: string
          modulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          disponivel?: boolean
          id?: string
          modulo: string
          updated_at?: string
        }
        Update: {
          acao?: string
          created_at?: string
          disponivel?: boolean
          id?: string
          modulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      produtos: {
        Row: {
          categoria_id: string | null
          codigo_barras: string
          codigo_interno: string
          created_at: string
          dados_fiscais: NonNullable<Json>
          descricao: string
          descricao_reduzida: string
          empresa_id: string
          estoque_maximo: number
          estoque_minimo: number
          id: string
          observacoes: string
          preco_custo: number
          preco_venda: number
          status: string
          unidade_medida_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          categoria_id?: string | null
          codigo_barras?: string
          codigo_interno: string
          created_at?: string
          dados_fiscais?: NonNullable<Json>
          descricao: string
          descricao_reduzida?: string
          empresa_id: string
          estoque_maximo?: number
          estoque_minimo?: number
          id?: string
          observacoes?: string
          preco_custo?: number
          preco_venda?: number
          status?: string
          unidade_medida_id?: string | null
          updated_at?: string
        }
        Update: {
          categoria_id?: string | null
          codigo_barras?: string
          codigo_interno?: string
          created_at?: string
          dados_fiscais?: NonNullable<Json>
          descricao?: string
          descricao_reduzida?: string
          empresa_id?: string
          estoque_maximo?: number
          estoque_minimo?: number
          id?: string
          observacoes?: string
          preco_custo?: number
          preco_venda?: number
          status?: string
          unidade_medida_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "produtos_categoria_id_empresa_id_fkey"
            columns: ["categoria_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "categorias"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "produtos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "produtos_unidade_medida_id_empresa_id_fkey"
            columns: ["unidade_medida_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "unidades_medida"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
          preferences: NonNullable<Json>
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id: string
          preferences?: NonNullable<Json>
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
          preferences?: NonNullable<Json>
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      tabela_preco_clientes: {
        Row: {
          cliente_id: string
          created_at: string
          criado_por: string | null
          empresa_id: string
          tabela_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          created_at?: string
          criado_por?: string | null
          empresa_id: string
          tabela_id: string
        }
        Update: {
          cliente_id?: string
          created_at?: string
          criado_por?: string | null
          empresa_id?: string
          tabela_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tabela_preco_clientes_cliente_id_empresa_id_fkey"
            columns: ["cliente_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "tabela_preco_clientes_tabela_id_empresa_id_fkey"
            columns: ["tabela_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "tabelas_precos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      tabela_preco_faixas: {
        Row: {
          a_partir: number
          empresa_id: string
          id: string
          item_id: string
          preco: number
        }
        ComputedFields: never
        Insert: {
          a_partir: number
          empresa_id: string
          id?: string
          item_id: string
          preco: number
        }
        Update: {
          a_partir?: number
          empresa_id?: string
          id?: string
          item_id?: string
          preco?: number
        }
        Relationships: [
          {
            foreignKeyName: "tabela_preco_faixas_item_id_empresa_id_fkey"
            columns: ["item_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "tabela_preco_itens"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      tabela_preco_historico: {
        Row: {
          alvo: string
          created_at: string
          empresa_id: string
          id: string
          justificativa: string
          operacao: string
          ordem: number
          produto_id: string | null
          tabela_id: string
          tabela_nome: string
          user_id: string | null
          usuario_nome: string
          valor_anterior: string
          valor_novo: string
        }
        ComputedFields: never
        Insert: {
          alvo?: string
          created_at?: string
          empresa_id: string
          id?: string
          justificativa?: string
          operacao: string
          ordem?: never
          produto_id?: string | null
          tabela_id: string
          tabela_nome: string
          user_id?: string | null
          usuario_nome?: string
          valor_anterior?: string
          valor_novo?: string
        }
        Update: {
          alvo?: string
          created_at?: string
          empresa_id?: string
          id?: string
          justificativa?: string
          operacao?: string
          ordem?: never
          produto_id?: string | null
          tabela_id?: string
          tabela_nome?: string
          user_id?: string | null
          usuario_nome?: string
          valor_anterior?: string
          valor_novo?: string
        }
        Relationships: [
          {
            foreignKeyName: "tabela_preco_historico_tabela_id_empresa_id_fkey"
            columns: ["tabela_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "tabelas_precos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      tabela_preco_itens: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          observacao: string
          preco: number
          produto_id: string
          quantidade_minima: number | null
          status: string
          tabela_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          observacao?: string
          preco: number
          produto_id: string
          quantidade_minima?: number | null
          status?: string
          tabela_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          observacao?: string
          preco?: number
          produto_id?: string
          quantidade_minima?: number | null
          status?: string
          tabela_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tabela_preco_itens_produto_id_empresa_id_fkey"
            columns: ["produto_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "produtos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "tabela_preco_itens_tabela_id_empresa_id_fkey"
            columns: ["tabela_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "tabelas_precos"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      tabela_preco_vendedores: {
        Row: {
          created_at: string
          criado_por: string | null
          empresa_id: string
          tabela_id: string
          vendedor_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          criado_por?: string | null
          empresa_id: string
          tabela_id: string
          vendedor_id: string
        }
        Update: {
          created_at?: string
          criado_por?: string | null
          empresa_id?: string
          tabela_id?: string
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tabela_preco_vendedores_tabela_id_empresa_id_fkey"
            columns: ["tabela_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "tabelas_precos"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "tabela_preco_vendedores_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      tabelas_precos: {
        Row: {
          atualizado_por: string | null
          atualizado_por_nome: string
          codigo: number
          created_at: string
          criado_por: string | null
          criado_por_nome: string
          descricao: string
          empresa_id: string
          fim: string | null
          id: string
          inicio: string
          modalidade: string
          nome: string
          observacoes: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          atualizado_por?: string | null
          atualizado_por_nome?: string
          codigo: number
          created_at?: string
          criado_por?: string | null
          criado_por_nome?: string
          descricao?: string
          empresa_id: string
          fim?: string | null
          id?: string
          inicio: string
          modalidade?: string
          nome: string
          observacoes?: string
          status?: string
          updated_at?: string
        }
        Update: {
          atualizado_por?: string | null
          atualizado_por_nome?: string
          codigo?: number
          created_at?: string
          criado_por?: string | null
          criado_por_nome?: string
          descricao?: string
          empresa_id?: string
          fim?: string | null
          id?: string
          inicio?: string
          modalidade?: string
          nome?: string
          observacoes?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tabelas_precos_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      unidades_medida: {
        Row: {
          created_at: string
          descricao: string
          empresa_id: string
          id: string
          simbolo: string
          status: string
          unidade: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao: string
          empresa_id: string
          id?: string
          simbolo?: string
          status?: string
          unidade: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          empresa_id?: string
          id?: string
          simbolo?: string
          status?: string
          unidade?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "unidades_medida_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          empresa_id: string
          id: string
          observacoes: string
          perfil_id: string
          status: string
          trocar_senha: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          observacoes?: string
          perfil_id: string
          status?: string
          trocar_senha?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          observacoes?: string
          perfil_id?: string
          status?: string
          trocar_senha?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_roles_perfil_id_empresa_id_fkey"
            columns: ["perfil_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id", "empresa_id"]
          },
        ]
      }
      usuario_permissoes: {
        Row: {
          created_at: string
          efeito: string
          permissao_id: string
          updated_at: string
          user_role_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          efeito: string
          permissao_id: string
          updated_at?: string
          user_role_id: string
        }
        Update: {
          created_at?: string
          efeito?: string
          permissao_id?: string
          updated_at?: string
          user_role_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "usuario_permissoes_permissao_id_fkey"
            columns: ["permissao_id"]
            isOneToOne: false
            referencedRelation: "permissoes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usuario_permissoes_user_role_id_fkey"
            columns: ["user_role_id"]
            isOneToOne: false
            referencedRelation: "user_roles"
            referencedColumns: ["id"]
          },
        ]
      }
      vendedor_clientes: {
        Row: {
          cliente_id: string
          created_at: string
          criado_por: string | null
          empresa_id: string
          vendedor_id: string
        }
        ComputedFields: never
        Insert: {
          cliente_id: string
          created_at?: string
          criado_por?: string | null
          empresa_id: string
          vendedor_id: string
        }
        Update: {
          cliente_id?: string
          created_at?: string
          criado_por?: string | null
          empresa_id?: string
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vendedor_clientes_cliente_id_empresa_id_fkey"
            columns: ["cliente_id", "empresa_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["id", "empresa_id"]
          },
          {
            foreignKeyName: "vendedor_clientes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
            referencedRelation: "empresas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vendedor_clientes_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      access_actor: { Args: Record<PropertyKey, never>; Returns: string }
      access_admin_event: {
        Args: {
          _detalhes: Json
          _empresa: string
          _evento: string
          _role: string
        }
        Returns: undefined
      }
      access_attach_user: {
        Args: { _actor: string; _dados: Json; _empresa: string; _user: string }
        Returns: string
      }
      access_audit: {
        Args: {
          _ate: string
          _de: string
          _empresa: string
          _limit: number
          _modulo: string
          _offset: number
          _usuario: string
        }
        Returns: Json
      }
      access_catalog: {
        Args: { _empresa: string }
        Returns: {
          acao: string
          id: string
          modulo: string
        }[]
      }
      access_check_new_user: {
        Args: {
          _email: string
          _empresa: string
          _nome: string
          _perfil: string
          _username: string
        }
        Returns: undefined
      }
      access_guard: { Args: { _empresa: string }; Returns: undefined }
      access_has: {
        Args: { _acao: string; _empresa: string; _modulo: string; _uid: string }
        Returns: boolean
      }
      access_identity_ready: { Args: { _uid: string }; Returns: boolean }
      access_is_admin: {
        Args: { _empresa: string; _uid: string }
        Returns: boolean
      }
      access_lock: { Args: { _empresa: string }; Returns: undefined }
      access_person_check: {
        Args: { _nome: string; _username: string }
        Returns: undefined
      }
      access_profile_check: {
        Args: { _empresa: string; _perfil: string }
        Returns: undefined
      }
      access_profiles: {
        Args: { _empresa: string }
        Returns: {
          created_at: string
          descricao: string
          id: string
          nome: string
          permissoes: string[]
          status: string
          usuarios: number
        }[]
      }
      access_require: {
        Args: { _acao: string; _empresa: string; _modulo: string }
        Returns: undefined
      }
      access_require_hold: {
        Args: { _empresa: string; _ids: string[] }
        Returns: undefined
      }
      access_require_manage: {
        Args: { _empresa: string; _role: string }
        Returns: undefined
      }
      access_require_valid: { Args: { _ids: string[] }; Returns: undefined }
      access_target: {
        Args: { _empresa: string; _role: string }
        Returns: string
      }
      access_user_detail: {
        Args: { _empresa: string; _role: string }
        Returns: Json
      }
      access_users: {
        Args: { _empresa: string }
        Returns: {
          administrador: boolean
          created_at: string
          email: string
          individuais: number
          nome: string
          observacoes: string
          perfil_id: string
          perfil_nome: string
          proprio: boolean
          role_id: string
          status: string
          trocar_senha: boolean
          ultimo_acesso: string
          user_id: string
          username: string
        }[]
      }
      allowed_companies: {
        Args: { _acao: string; _modulo: string }
        Returns: string[]
      }
      authorize_order_price: {
        Args: { _empresa: string; _id: string; _motivo: string }
        Returns: undefined
      }
      auto_reconcile_statement: {
        Args: { _conta: string; _empresa: string }
        Returns: number
      }
      cancel_finance_title: {
        Args: { _empresa: string; _id: string; _motivo: string }
        Returns: string
      }
      catalog_document_valid: {
        Args: { kind: string; v: string }
        Returns: boolean
      }
      change_order_status: {
        Args: {
          _empresa: string
          _id: string
          _motivo?: string
          _status: string
        }
        Returns: string
      }
      change_stock_transfer: {
        Args: { _acao: string; _empresa: string; _id: string }
        Returns: string
      }
      close_stock_inventory: {
        Args: { _acao: string; _empresa: string; _id: string }
        Returns: string
      }
      count_stock_inventory: {
        Args: { _contagens: Json; _empresa: string; _id: string }
        Returns: number
      }
      create_company: {
        Args: { _cnpj: string; _nome_fantasia: string; _razao_social: string }
        Returns: string
      }
      dashboard_summary: {
        Args: { _ate: string; _de: string; _empresa: string }
        Returns: Json
      }
      delete_statement_import: {
        Args: { _empresa: string; _id: string }
        Returns: string
      }
      effective_permissions: {
        Args: { _empresa: string; _uid: string }
        Returns: {
          acao: string
          modulo: string
          permissao_id: string
        }[]
      }
      finance_accounts: {
        Args: { _empresa: string }
        Returns: {
          banco: string
          data_saldo_inicial: string
          descricao: string
          entradas: string
          id: string
          saidas: string
          saldo: string
          saldo_inicial: string
          status: string
          tipo: string
        }[]
      }
      finance_cancel_title_internal: {
        Args: { _empresa: string; _motivo: string; _titulo: string }
        Returns: undefined
      }
      finance_cash_flow: {
        Args: {
          _ate: string
          _categoria: string
          _conta: string
          _de: string
          _empresa: string
          _tipo: string
          _visao: string
        }
        Returns: Json
      }
      finance_companies: { Args: Record<PropertyKey, never>; Returns: string[] }
      finance_insert_installments: {
        Args: {
          _empresa: string
          _parcelas: Json
          _tipo: string
          _titulo: string
        }
        Returns: number
      }
      finance_installments: {
        Args: {
          _ate: string
          _categoria: string
          _de: string
          _empresa: string
          _limit: number
          _offset: number
          _parceiro: string
          _q: string
          _situacao: string
          _tipo: string
        }
        Returns: {
          categoria: string
          desconto: string
          descricao: string
          documento: string
          juros: string
          multa: string
          origem: string
          parceiro_nome: string
          parcela_id: string
          parcela_numero: number
          quantidade_parcelas: number
          saldo: string
          situacao: string
          soma_saldo: string
          tipo: string
          titulo_id: string
          titulo_numero: number
          total: number
          valor_atualizado: string
          valor_baixado: string
          valor_original: string
          vencimento: string
        }[]
      }
      finance_lock: { Args: { _empresa: string }; Returns: undefined }
      finance_money: { Args: { _value: string }; Returns: number }
      finance_post_order: {
        Args: { _empresa: string; _pedido: string }
        Returns: string
      }
      finance_refresh_title: { Args: { _titulo: string }; Returns: undefined }
      finance_require: {
        Args: { _acao: string; _empresa: string; _modulo: string }
        Returns: undefined
      }
      finance_reverse_settlement: {
        Args: { _baixa: string; _empresa: string; _motivo: string }
        Returns: string
      }
      finance_reverse_transfer: {
        Args: { _empresa: string; _id: string; _motivo: string }
        Returns: string
      }
      finance_settle: {
        Args: { _dados: Json; _empresa: string; _parcela: string }
        Returns: string
      }
      finance_statement: {
        Args: {
          _ate: string
          _conta: string
          _de: string
          _empresa: string
          _limit: number
          _offset: number
        }
        Returns: Json
      }
      finance_title_detail: {
        Args: { _empresa: string; _id: string }
        Returns: Json
      }
      finance_today: { Args: Record<PropertyKey, never>; Returns: string }
      finance_transfer: {
        Args: { _dados: Json; _empresa: string }
        Returns: string
      }
      ignore_statement_entry: {
        Args: { _empresa: string; _ignorar: boolean; _lancamento: string }
        Returns: string
      }
      import_bank_statement: {
        Args: { _dados: Json; _empresa: string }
        Returns: Json
      }
      initialize_company: { Args: { _fields: Json }; Returns: string }
      my_companies: { Args: Record<PropertyKey, never>; Returns: string[] }
      my_permissions: {
        Args: { _empresa: string }
        Returns: {
          acao: string
          modulo: string
        }[]
      }
      notifications_summary: { Args: { _empresa: string }; Returns: Json }
      order_amount: {
        Args: { _scale: number; _value: string }
        Returns: number
      }
      order_finance_state: {
        Args: { _empresa: string; _pedido: string }
        Returns: Json
      }
      order_price_tables: {
        Args: { _data: string; _empresa: string }
        Returns: Json
      }
      order_prices: {
        Args: { _dados: Json; _empresa: string; _pedido: string }
        Returns: Json
      }
      order_stock_available: {
        Args: { _empresa: string; _produtos: string[]; _tipo: string }
        Returns: Json
      }
      order_stock_state: {
        Args: { _empresa: string; _pedido: string }
        Returns: Json
      }
      order_trace: {
        Args: { _empresa: string; _pedido: string }
        Returns: Json
      }
      password_changed: { Args: Record<PropertyKey, never>; Returns: undefined }
      post_order_finance: {
        Args: { _empresa: string; _pedido: string }
        Returns: string
      }
      post_order_stock: {
        Args: { _empresa: string; _pedido: string }
        Returns: string
      }
      price_adjusted: {
        Args: { _passo: number; _percentual: number; _preco: number }
        Returns: number
      }
      price_applicable: {
        Args: {
          _cliente: string
          _data: string
          _empresa: string
          _tabela: string
          _vendedor: string
        }
        Returns: Json
      }
      price_candidates: {
        Args: {
          _cliente: string
          _data: string
          _empresa: string
          _tabela: string
          _vendedor: string
        }
        Returns: {
          nivel: number
          origem: string
          tabela_id: string
          vinculado: string
        }[]
      }
      price_client_info: {
        Args: { _cliente: string; _empresa: string }
        Returns: Json
      }
      price_clients: {
        Args: { _empresa: string; _pagina: number; _q: string }
        Returns: Json
      }
      price_conflict_check: { Args: { _id: string }; Returns: undefined }
      price_conflict_text: {
        Args: { _nivel: number; _nomes: string }
        Returns: string
      }
      price_copy_items: {
        Args: {
          _de: string
          _empresa: string
          _faixas: boolean
          _motivo: string
          _para: string
          _substituir: boolean
        }
        Returns: number
      }
      price_date: { Args: { _data: string }; Returns: string }
      price_history: { Args: { _empresa: string; _f: Json }; Returns: Json }
      price_item_check: {
        Args: {
          _cliente: string
          _data: string
          _descricao: string
          _empresa: string
          _item: Json
          _mesmo: boolean
          _pedido: string
          _pos: number
          _preco: number
          _produto: string
          _q: number
          _tabela: string
          _vendedor: string
        }
        Returns: Json
      }
      price_items_adjust: {
        Args: {
          _aplicar: boolean
          _dados: Json
          _empresa: string
          _tabela: string
        }
        Returns: Json
      }
      price_items_copy: {
        Args: {
          _empresa: string
          _origem: string
          _substituir: boolean
          _tabela: string
        }
        Returns: number
      }
      price_items_remove: {
        Args: {
          _empresa: string
          _motivo: string
          _produtos: string[]
          _tabela: string
        }
        Returns: number
      }
      price_items_save: {
        Args: {
          _empresa: string
          _itens: Json
          _motivo: string
          _tabela: string
        }
        Returns: number
      }
      price_limit_check: {
        Args: {
          _autorizado: number
          _desc: number
          _empresa: string
          _linhas: Json
          _tipo: string
          _total: number
        }
        Returns: number
      }
      price_links: { Args: { _empresa: string; _f: Json }; Returns: Json }
      price_links_apply: {
        Args: {
          _clientes: string[]
          _empresa: string
          _id: string
          _modalidade: string
          _motivo: string
          _vendedores: string[]
        }
        Returns: undefined
      }
      price_lock: { Args: { _empresa: string }; Returns: undefined }
      price_log: {
        Args: {
          _alvo: string
          _antes: string
          _depois: string
          _motivo: string
          _operacao: string
          _produto?: string
          _tabela: string
        }
        Returns: undefined
      }
      price_open: {
        Args: { _empresa: string; _id: string }
        Returns: {
          atualizado_por: string | null
          atualizado_por_nome: string
          codigo: number
          created_at: string
          criado_por: string | null
          criado_por_nome: string
          descricao: string
          empresa_id: string
          fim: string | null
          id: string
          inicio: string
          modalidade: string
          nome: string
          observacoes: string
          status: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tabelas_precos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      price_products: {
        Args: {
          _codigos: string[]
          _empresa: string
          _pagina: number
          _q: string
          _tabela: string
        }
        Returns: Json
      }
      price_qty: { Args: { _valor: number }; Returns: string }
      price_reason: {
        Args: { _origem: string; _vinculado: string }
        Returns: string
      }
      price_require: {
        Args: { _acao: string; _empresa: string; _modulo: string }
        Returns: undefined
      }
      price_resolve: {
        Args: {
          _cliente: string
          _data: string
          _empresa: string
          _produto: string
          _quantidade: number
          _tabela?: string
          _vendedor: string
        }
        Returns: Json
      }
      price_sellers: { Args: { _empresa: string }; Returns: Json }
      price_situation: {
        Args: { _fim: string; _inicio: string; _status: string }
        Returns: string
      }
      price_table: { Args: { _empresa: string; _id: string }; Returns: Json }
      price_table_duplicate: {
        Args: { _dados: Json; _empresa: string; _id: string }
        Returns: string
      }
      price_table_items: {
        Args: { _empresa: string; _f: Json; _id: string }
        Returns: Json
      }
      price_table_links: {
        Args: {
          _clientes: string[]
          _empresa: string
          _id: string
          _modalidade: string
          _motivo: string
          _vendedores: string[]
        }
        Returns: undefined
      }
      price_table_save: {
        Args: { _dados: Json; _empresa: string; _id: string }
        Returns: string
      }
      price_table_status: {
        Args: {
          _empresa: string
          _id: string
          _motivo: string
          _status: string
        }
        Returns: undefined
      }
      price_tables: { Args: { _empresa: string; _f: Json }; Returns: Json }
      price_text: { Args: { _valor: number }; Returns: string }
      price_tiers_text: { Args: { _item: string }; Returns: string }
      price_touch: { Args: { _tabela: string }; Returns: undefined }
      price_user_name: { Args: Record<PropertyKey, never>; Returns: string }
      reconcile_statement_entry: {
        Args: { _empresa: string; _lancamento: string; _movimentos: string[] }
        Returns: string
      }
      report_balance: {
        Args: { _empresa: string; _filtros: Json }
        Returns: Json
      }
      report_balance_base: {
        Args: { _ate: string; _de: string; _empresa: string; _f: Json }
        Returns: {
          categoria: string
          conta: string
          data: string
          descricao: string
          destino_conta: string
          documento: string
          estorno: boolean
          grupo: string
          id: string
          ordem: number
          origem_conta: string
          parceiro: string
          raiz_id: string
          sub_id: string
          subcategoria: string
          titulo_id: string
          titulo_numero: number
          titulo_tipo: string
          valor: number
        }[]
      }
      report_balance_moves: {
        Args: {
          _desc: boolean
          _empresa: string
          _exportar: boolean
          _filtros: Json
          _limite: number
          _ordem: string
          _pagina: number
        }
        Returns: Json
      }
      report_options: {
        Args: {
          _empresa: string
          _fonte: string
          _q: string
          _selecionado: string
        }
        Returns: Json
      }
      report_run: {
        Args: {
          _desc: boolean
          _empresa: string
          _exportar: boolean
          _filtros: Json
          _limite: number
          _ordem: string
          _pagina: number
          _relatorio: string
        }
        Returns: Json
      }
      role_permissions: { Args: { _role: string }; Returns: string[] }
      sales_client: { Args: { _empresa: string; _id: string }; Returns: Json }
      sales_client_visible: {
        Args: { _cliente: string; _empresa: string }
        Returns: boolean
      }
      sales_clients: {
        Args: { _empresa: string; _pagina: number; _q: string }
        Returns: Json
      }
      sales_home: { Args: { _empresa: string }; Returns: Json }
      sales_like: { Args: { _q: string }; Returns: string }
      sales_options: { Args: { _empresa: string }; Returns: Json }
      sales_order: { Args: { _empresa: string; _id: string }; Returns: Json }
      sales_order_row: {
        Args: {
          p: Omit<
            Database["public"]["Tables"]["pedidos"]["Row"],
            Database["public"]["Tables"]["pedidos"]["ComputedFields"]
          >
        }
        Returns: Json
      }
      sales_orders: {
        Args: {
          _ate: string
          _de: string
          _empresa: string
          _ordem: string
          _pagina: number
          _q: string
          _status: string
        }
        Returns: Json
      }
      sales_portfolio: {
        Args: { _empresa: string; _role: string }
        Returns: Json
      }
      sales_portfolio_set: {
        Args: {
          _cliente: string
          _empresa: string
          _role: string
          _vincular: boolean
        }
        Returns: undefined
      }
      sales_prices: {
        Args: { _cliente: string; _empresa: string; _itens: Json }
        Returns: Json
      }
      sales_products: {
        Args: {
          _categoria: string
          _cliente?: string
          _empresa: string
          _pagina: number
          _q: string
        }
        Returns: Json
      }
      sales_require: {
        Args: { _acao: string; _empresa: string }
        Returns: undefined
      }
      sales_save_order: {
        Args: { _chave: string; _dados: Json; _empresa: string }
        Returns: Json
      }
      save_access_profile: {
        Args: { _dados: Json; _empresa: string; _id: string }
        Returns: string
      }
      save_access_user: {
        Args: { _dados: Json; _empresa: string; _role: string }
        Returns: string
      }
      save_finance_category: {
        Args: { _dados: Json; _empresa: string; _id: string }
        Returns: string
      }
      save_finance_title: {
        Args: { _dados: Json; _empresa: string; _id: string; _tipo: string }
        Returns: string
      }
      save_my_preferences: { Args: { _prefs: Json }; Returns: Json }
      save_order: {
        Args: { _dados: Json; _empresa: string; _id: string; _tipo: string }
        Returns: string
      }
      save_settings: {
        Args: { _dados: Json; _empresa: string; _secao: string }
        Returns: undefined
      }
      save_stock_location: {
        Args: { _dados: Json; _empresa: string; _id: string }
        Returns: string
      }
      save_stock_transfer: {
        Args: { _dados: Json; _empresa: string }
        Returns: string
      }
      save_user_permissions: {
        Args: { _empresa: string; _itens: Json; _role: string }
        Returns: number
      }
      settings_admin: { Args: { _empresa: string }; Returns: Json }
      settings_due_check: {
        Args: {
          _empresa: string
          _parcelas: Json
          _tipo: string
          _titulo: string
        }
        Returns: undefined
      }
      settings_history: {
        Args: { _empresa: string; _limit: number; _offset: number }
        Returns: Json
      }
      settings_order_check: {
        Args: {
          _acr: number
          _desc: number
          _empresa: string
          _linhas: Json
          _tipo: string
          _total: number
        }
        Returns: undefined
      }
      settings_partial: {
        Args: { _empresa: string; _tipo: string }
        Returns: boolean
      }
      settings_pick: {
        Args: { _chaves: string[]; _dados: Json }
        Returns: Json
      }
      settings_read: { Args: { _empresa: string }; Returns: Json }
      settings_settle_check: {
        Args: {
          _desconto: number
          _empresa: string
          _juros: number
          _multa: number
          _tipo: string
        }
        Returns: undefined
      }
      settings_status_check: {
        Args: {
          _de: string
          _empresa: string
          _id: string
          _para: string
          _tipo: string
        }
        Returns: undefined
      }
      settings_tolerance: {
        Args: { _empresa: string; _tipo: string }
        Returns: number
      }
      start_stock_inventory: {
        Args: { _dados: Json; _empresa: string }
        Returns: string
      }
      statement_candidates: {
        Args: { _empresa: string; _lancamento: string }
        Returns: Json
      }
      statement_link: {
        Args: {
          _empresa: string
          _lancamento: Omit<
            Database["public"]["Tables"]["extrato_lancamentos"]["Row"],
            Database["public"]["Tables"]["extrato_lancamentos"]["ComputedFields"]
          >
          _movimentos: string[]
        }
        Returns: undefined
      }
      statement_reconciliation: {
        Args: {
          _ate: string
          _conta: string
          _de: string
          _empresa: string
          _limit: number
          _offset: number
          _situacao: string
        }
        Returns: Json
      }
      stock_audit: {
        Args: {
          _acao: string
          _antes: Json
          _depois: Json
          _empresa: string
          _id: string
          _modulo: string
          _tabela: string
        }
        Returns: undefined
      }
      stock_companies: { Args: Record<PropertyKey, never>; Returns: string[] }
      stock_default_location: { Args: { _empresa: string }; Returns: string }
      stock_inventory_detail: {
        Args: { _empresa: string; _id: string }
        Returns: Json
      }
      stock_lock: { Args: { _empresa: string }; Returns: undefined }
      stock_manual: {
        Args: { _dados: Json; _empresa: string }
        Returns: string
      }
      stock_position: {
        Args: {
          _categoria: string
          _empresa: string
          _limit: number
          _local: string
          _offset: number
          _q: string
          _situacao: string
        }
        Returns: {
          categoria: string
          codigo: string
          custo_medio: string
          descricao: string
          estoque_maximo: string
          estoque_minimo: string
          produto_id: string
          quantidade: string
          situacao: string
          total: number
          unidade: string
        }[]
      }
      stock_post: {
        Args: {
          _chave: string
          _documento: string
          _empresa: string
          _estorno_de: string
          _linhas: Json
          _motivo: string
          _observacao: string
          _origem: string
          _origem_id: string
          _tipo: string
        }
        Returns: string
      }
      stock_post_order: {
        Args: { _empresa: string; _pedido: string }
        Returns: string
      }
      stock_reverse: {
        Args: { _documento: string; _empresa: string; _motivo: string }
        Returns: string
      }
      stock_reverse_internal: {
        Args: { _documento: string; _empresa: string; _motivo: string }
        Returns: string
      }
      stock_user_name: { Args: Record<PropertyKey, never>; Returns: string }
      unreconcile_statement_entry: {
        Args: { _empresa: string; _lancamento: string }
        Returns: string
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
