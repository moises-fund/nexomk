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
            foreignKeyName: "clientes_empresa_id_fkey"
            columns: ["empresa_id"]
            isOneToOne: false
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
          id: string
          pedido_id: string
          preco_unitario: number
          produto_codigo: string
          produto_descricao: string
          produto_id: string
          quantidade: number
          sequencia: number
          subtotal: number
          unidade: string
          unidade_medida_id: string | null
        }
        ComputedFields: never
        Insert: {
          acrescimo?: number
          created_at?: string
          desconto?: number
          empresa_id: string
          id?: string
          pedido_id: string
          preco_unitario: number
          produto_codigo?: string
          produto_descricao: string
          produto_id: string
          quantidade: number
          sequencia: number
          subtotal: number
          unidade?: string
          unidade_medida_id?: string | null
        }
        Update: {
          acrescimo?: number
          created_at?: string
          desconto?: number
          empresa_id?: string
          id?: string
          pedido_id?: string
          preco_unitario?: number
          produto_codigo?: string
          produto_descricao?: string
          produto_id?: string
          quantidade?: number
          sequencia?: number
          subtotal?: number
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
          cancelado_em: string | null
          cancelado_por: string | null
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
          parceiro_documento: string
          parceiro_nome: string
          previsao_entrega: string | null
          quantidade_itens: number
          status: string
          status_antes_cancelamento: string | null
          tipo: string
          updated_at: string
          valor_liquido: number
          valor_total: number
        }
        ComputedFields: never
        Insert: {
          acrescimo?: number
          atualizado_por?: string | null
          cancelado_em?: string | null
          cancelado_por?: string | null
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
          parceiro_documento?: string
          parceiro_nome?: string
          previsao_entrega?: string | null
          quantidade_itens?: number
          status?: string
          status_antes_cancelamento?: string | null
          tipo: string
          updated_at?: string
          valor_liquido?: number
          valor_total?: number
        }
        Update: {
          acrescimo?: number
          atualizado_por?: string | null
          cancelado_em?: string | null
          cancelado_por?: string | null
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
          parceiro_documento?: string
          parceiro_nome?: string
          previsao_entrega?: string | null
          quantidade_itens?: number
          status?: string
          status_antes_cancelamento?: string | null
          tipo?: string
          updated_at?: string
          valor_liquido?: number
          valor_total?: number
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
          nome: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          descricao?: string
          empresa_id: string
          id?: string
          nome: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          descricao?: string
          empresa_id?: string
          id?: string
          nome?: string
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
          id: string
          modulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          acao: string
          created_at?: string
          id?: string
          modulo: string
          updated_at?: string
        }
        Update: {
          acao?: string
          created_at?: string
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
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id: string
          preferences?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
          preferences?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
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
          perfil_id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          empresa_id: string
          id?: string
          perfil_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          empresa_id?: string
          id?: string
          perfil_id?: string
          status?: string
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allowed_companies: {
        Args: { _acao: string; _modulo: string }
        Returns: string[]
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
      create_company: {
        Args: { _cnpj: string; _nome_fantasia: string; _razao_social: string }
        Returns: string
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
      order_amount: {
        Args: { _scale: number; _value: string }
        Returns: number
      }
      save_order: {
        Args: { _dados: Json; _empresa: string; _id: string; _tipo: string }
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
