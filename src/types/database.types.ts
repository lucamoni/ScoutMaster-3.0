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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      anticipi_capi: {
        Row: {
          anno_scout: string
          created_at: string
          created_by: string
          created_by_name: string
          data_spesa: string
          descrizione: string
          file_name: string | null
          file_path: string | null
          fingerprint: string
          id: string
          importo: number
          metodo: string
          movimento_id: string | null
        }
        ComputedFields: never
        Insert: {
          anno_scout: string
          created_at?: string
          created_by: string
          created_by_name: string
          data_spesa: string
          descrizione: string
          file_name?: string | null
          file_path?: string | null
          fingerprint: string
          id: string
          importo: number
          metodo: string
          movimento_id?: string | null
        }
        Update: {
          anno_scout?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          data_spesa?: string
          descrizione?: string
          file_name?: string | null
          file_path?: string | null
          fingerprint?: string
          id?: string
          importo?: number
          metodo?: string
          movimento_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "anticipi_capi_movimento_id_fkey"
            columns: ["movimento_id"]
            isOneToOne: true
            referencedRelation: "registro_spese"
            referencedColumns: ["id"]
          },
        ]
      }
      candidature_buonacaccia: {
        Row: {
          created_at: string | null
          data_candidatura: string | null
          evento_id: string | null
          id: string
          metodo_pagamento: string | null
          note: string | null
          quota_pagata: boolean | null
          ragazzo_id: string | null
          specialita_competenza_scelta: string | null
          stato_iscrizione: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          data_candidatura?: string | null
          evento_id?: string | null
          id?: string
          metodo_pagamento?: string | null
          note?: string | null
          quota_pagata?: boolean | null
          ragazzo_id?: string | null
          specialita_competenza_scelta?: string | null
          stato_iscrizione?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          data_candidatura?: string | null
          evento_id?: string | null
          id?: string
          metodo_pagamento?: string | null
          note?: string | null
          quota_pagata?: boolean | null
          ragazzo_id?: string | null
          specialita_competenza_scelta?: string | null
          stato_iscrizione?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "candidature_buonacaccia_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventi_buonacaccia"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "candidature_buonacaccia_ragazzo_id_fkey"
            columns: ["ragazzo_id"]
            isOneToOne: false
            referencedRelation: "ragazzi"
            referencedColumns: ["id"]
          },
        ]
      }
      categorie_documenti: {
        Row: {
          created_at: string | null
          id: string
          nome: string
          obbligatorio: boolean | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          nome: string
          obbligatorio?: boolean | null
        }
        Update: {
          created_at?: string | null
          id?: string
          nome?: string
          obbligatorio?: boolean | null
        }
        Relationships: []
      }
      categorie_spesa: {
        Row: {
          id: string
          nome: string
          tipo_movimento: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          nome: string
          tipo_movimento?: string | null
        }
        Update: {
          id?: string
          nome?: string
          tipo_movimento?: string | null
        }
        Relationships: []
      }
      documenti: {
        Row: {
          data_caricamento: string | null
          data_documento: string | null
          data_scadenza: string | null
          file_url: string
          id: string
          nome_file: string
          note_estratte: string | null
          ragazzo_id: string | null
          tipo_documento: string
        }
        ComputedFields: never
        Insert: {
          data_caricamento?: string | null
          data_documento?: string | null
          data_scadenza?: string | null
          file_url: string
          id?: string
          nome_file: string
          note_estratte?: string | null
          ragazzo_id?: string | null
          tipo_documento: string
        }
        Update: {
          data_caricamento?: string | null
          data_documento?: string | null
          data_scadenza?: string | null
          file_url?: string
          id?: string
          nome_file?: string
          note_estratte?: string | null
          ragazzo_id?: string | null
          tipo_documento?: string
        }
        Relationships: [
          {
            foreignKeyName: "documenti_ragazzo_id_fkey"
            columns: ["ragazzo_id"]
            isOneToOne: false
            referencedRelation: "ragazzi"
            referencedColumns: ["id"]
          },
        ]
      }
      documenti_annuali: {
        Row: {
          anno_scout: string
          created_at: string
          dati: NonNullable<Json>
          file_url: string | null
          id: string
          kind: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anno_scout: string
          created_at?: string
          dati: NonNullable<Json>
          file_url?: string | null
          id: string
          kind: string
          updated_at?: string
        }
        Update: {
          anno_scout?: string
          created_at?: string
          dati?: NonNullable<Json>
          file_url?: string | null
          id?: string
          kind?: string
          updated_at?: string
        }
        Relationships: []
      }
      eventi: {
        Row: {
          data_inizio: string | null
          id: string
          metodo_pagamento: string | null
          nome_evento: string
          quota_standard: number | null
          tipo_evento: string | null
        }
        ComputedFields: never
        Insert: {
          data_inizio?: string | null
          id?: string
          metodo_pagamento?: string | null
          nome_evento: string
          quota_standard?: number | null
          tipo_evento?: string | null
        }
        Update: {
          data_inizio?: string | null
          id?: string
          metodo_pagamento?: string | null
          nome_evento?: string
          quota_standard?: number | null
          tipo_evento?: string | null
        }
        Relationships: []
      }
      eventi_buonacaccia: {
        Row: {
          apertura_iscrizioni: string | null
          branca: string
          categoria: string
          chiusura_iscrizioni: string | null
          costo_evento: number | null
          created_at: string | null
          data_fine: string | null
          data_inizio: string | null
          id: string
          luogo: string | null
          monitorato: boolean | null
          note: string | null
          regione: string | null
          titolo: string
          url_evento: string | null
        }
        ComputedFields: never
        Insert: {
          apertura_iscrizioni?: string | null
          branca: string
          categoria: string
          chiusura_iscrizioni?: string | null
          costo_evento?: number | null
          created_at?: string | null
          data_fine?: string | null
          data_inizio?: string | null
          id?: string
          luogo?: string | null
          monitorato?: boolean | null
          note?: string | null
          regione?: string | null
          titolo: string
          url_evento?: string | null
        }
        Update: {
          apertura_iscrizioni?: string | null
          branca?: string
          categoria?: string
          chiusura_iscrizioni?: string | null
          costo_evento?: number | null
          created_at?: string | null
          data_fine?: string | null
          data_inizio?: string | null
          id?: string
          luogo?: string | null
          monitorato?: boolean | null
          note?: string | null
          regione?: string | null
          titolo?: string
          url_evento?: string | null
        }
        Relationships: []
      }
      gmail_connection: {
        Row: {
          email: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          email: string
          id: string
          token: string
        }
        Update: {
          email?: string
          id?: string
          token?: string
        }
        Relationships: []
      }
      impostazioni: {
        Row: {
          chiave: string
          valore: string
        }
        ComputedFields: never
        Insert: {
          chiave: string
          valore: string
        }
        Update: {
          chiave?: string
          valore?: string
        }
        Relationships: []
      }
      link_utili: {
        Row: {
          created_at: string | null
          descrizione: string | null
          id: string
          ordine: number | null
          titolo: string
          url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          descrizione?: string | null
          id?: string
          ordine?: number | null
          titolo: string
          url: string
        }
        Update: {
          created_at?: string | null
          descrizione?: string | null
          id?: string
          ordine?: number | null
          titolo?: string
          url?: string
        }
        Relationships: []
      }
      modelli_documenti: {
        Row: {
          data_caricamento: string | null
          file_url: string
          id: string
          nome_modello: string
          tipo_file: string | null
        }
        ComputedFields: never
        Insert: {
          data_caricamento?: string | null
          file_url: string
          id?: string
          nome_modello: string
          tipo_file?: string | null
        }
        Update: {
          data_caricamento?: string | null
          file_url?: string
          id?: string
          nome_modello?: string
          tipo_file?: string | null
        }
        Relationships: []
      }
      partecipazioni_eventi: {
        Row: {
          evento_id: string | null
          id: string
          metodo_pagamento: string | null
          quota_dovuta: number | null
          ragazzo_id: string | null
          riscosso: boolean | null
          scheda_medica_consegnata: boolean | null
          stato_presenza: string | null
        }
        ComputedFields: never
        Insert: {
          evento_id?: string | null
          id?: string
          metodo_pagamento?: string | null
          quota_dovuta?: number | null
          ragazzo_id?: string | null
          riscosso?: boolean | null
          scheda_medica_consegnata?: boolean | null
          stato_presenza?: string | null
        }
        Update: {
          evento_id?: string | null
          id?: string
          metodo_pagamento?: string | null
          quota_dovuta?: number | null
          ragazzo_id?: string | null
          riscosso?: boolean | null
          scheda_medica_consegnata?: boolean | null
          stato_presenza?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "partecipazioni_eventi_evento_id_fkey"
            columns: ["evento_id"]
            isOneToOne: false
            referencedRelation: "eventi"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "partecipazioni_eventi_ragazzo_id_fkey"
            columns: ["ragazzo_id"]
            isOneToOne: false
            referencedRelation: "ragazzi"
            referencedColumns: ["id"]
          },
        ]
      }
      pattuglie: {
        Row: {
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          nome: string
        }
        Update: {
          id?: string
          nome?: string
        }
        Relationships: []
      }
      payment_audit_logs: {
        Row: {
          actor_id: string | null
          after_data: NonNullable<Json>
          amount_after: number | null
          amount_before: number | null
          before_data: NonNullable<Json>
          created_at: string
          error_message: string | null
          evento_id: string | null
          id: number
          method_after: string | null
          method_before: string | null
          movimento_id: string | null
          operation: string
          outcome: string
          paid_after: boolean | null
          paid_before: boolean | null
          quota_mensile_id: string | null
          ragazzo_id: string | null
          source_id: string
          source_table: string
          transaction_id: number
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          after_data?: NonNullable<Json>
          amount_after?: number | null
          amount_before?: number | null
          before_data?: NonNullable<Json>
          created_at?: string
          error_message?: string | null
          evento_id?: string | null
          id?: never
          method_after?: string | null
          method_before?: string | null
          movimento_id?: string | null
          operation: string
          outcome?: string
          paid_after?: boolean | null
          paid_before?: boolean | null
          quota_mensile_id?: string | null
          ragazzo_id?: string | null
          source_id: string
          source_table: string
          transaction_id?: number
        }
        Update: {
          actor_id?: string | null
          after_data?: NonNullable<Json>
          amount_after?: number | null
          amount_before?: number | null
          before_data?: NonNullable<Json>
          created_at?: string
          error_message?: string | null
          evento_id?: string | null
          id?: never
          method_after?: string | null
          method_before?: string | null
          movimento_id?: string | null
          operation?: string
          outcome?: string
          paid_after?: boolean | null
          paid_before?: boolean | null
          quota_mensile_id?: string | null
          ragazzo_id?: string | null
          source_id?: string
          source_table?: string
          transaction_id?: number
        }
        Relationships: []
      }
      presenze_riunioni: {
        Row: {
          cognome: string
          created_at: string
          id: string
          nome: string
          presente: boolean
          ragazzo_id: string
          riunione_id: string
          squadriglia: string
        }
        ComputedFields: never
        Insert: {
          cognome: string
          created_at?: string
          id?: string
          nome: string
          presente?: boolean
          ragazzo_id: string
          riunione_id: string
          squadriglia?: string
        }
        Update: {
          cognome?: string
          created_at?: string
          id?: string
          nome?: string
          presente?: boolean
          ragazzo_id?: string
          riunione_id?: string
          squadriglia?: string
        }
        Relationships: [
          {
            foreignKeyName: "presenze_riunioni_ragazzo_id_fkey"
            columns: ["ragazzo_id"]
            isOneToOne: false
            referencedRelation: "ragazzi"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "presenze_riunioni_riunione_id_fkey"
            columns: ["riunione_id"]
            isOneToOne: false
            referencedRelation: "riunioni_reparto"
            referencedColumns: ["id"]
          },
        ]
      }
      prove_bonifico: {
        Row: {
          amount: number
          confirmed: boolean
          created_at: string
          date: string | null
          filename: string
          movement_amount: number
          movement_date: string
          movimento_id: string
          parent: number
          path: string
          payer: string
          ragazzo_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          confirmed?: boolean
          created_at?: string
          date?: string | null
          filename: string
          movement_amount: number
          movement_date: string
          movimento_id: string
          parent: number
          path: string
          payer: string
          ragazzo_id: string
        }
        Update: {
          amount?: number
          confirmed?: boolean
          created_at?: string
          date?: string | null
          filename?: string
          movement_amount?: number
          movement_date?: string
          movimento_id?: string
          parent?: number
          path?: string
          payer?: string
          ragazzo_id?: string
        }
        Relationships: []
      }
      quote_anticipi_capi: {
        Row: {
          anticipo_id: string
          id: string
          quota: number
          staff_id: string
          staff_name: string
        }
        ComputedFields: never
        Insert: {
          anticipo_id: string
          id?: string
          quota: number
          staff_id: string
          staff_name: string
        }
        Update: {
          anticipo_id?: string
          id?: string
          quota?: number
          staff_id?: string
          staff_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "quote_anticipi_capi_anticipo_id_fkey"
            columns: ["anticipo_id"]
            isOneToOne: false
            referencedRelation: "anticipi_capi"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_mensili: {
        Row: {
          anno_scout: string
          aprile: boolean | null
          data_contabile: string | null
          dicembre: boolean | null
          febbraio: boolean | null
          gennaio: boolean | null
          giugno: boolean | null
          id: string
          importo_mensile: number | null
          maggio: boolean | null
          marzo: boolean | null
          novembre: boolean | null
          ragazzo_id: string | null
        }
        ComputedFields: never
        Insert: {
          anno_scout: string
          aprile?: boolean | null
          data_contabile?: string | null
          dicembre?: boolean | null
          febbraio?: boolean | null
          gennaio?: boolean | null
          giugno?: boolean | null
          id?: string
          importo_mensile?: number | null
          maggio?: boolean | null
          marzo?: boolean | null
          novembre?: boolean | null
          ragazzo_id?: string | null
        }
        Update: {
          anno_scout?: string
          aprile?: boolean | null
          data_contabile?: string | null
          dicembre?: boolean | null
          febbraio?: boolean | null
          gennaio?: boolean | null
          giugno?: boolean | null
          id?: string
          importo_mensile?: number | null
          maggio?: boolean | null
          marzo?: boolean | null
          novembre?: boolean | null
          ragazzo_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_mensili_ragazzo_id_fkey"
            columns: ["ragazzo_id"]
            isOneToOne: false
            referencedRelation: "ragazzi"
            referencedColumns: ["id"]
          },
        ]
      }
      ragazzi: {
        Row: {
          attivo: boolean | null
          codice_censimento: string | null
          codice_fiscale: string | null
          cognome: string
          data_nascita: string | null
          foglio_privacy_firmato: boolean | null
          genitore_1_codice_fiscale: string | null
          genitore_1_email: string | null
          genitore_1_nome: string | null
          genitore_1_telefono: string | null
          genitore_2_codice_fiscale: string | null
          genitore_2_email: string | null
          genitore_2_nome: string | null
          genitore_2_telefono: string | null
          id: string
          importo_censimento: number | null
          nome: string
          note_sanitarie: string | null
          partecipazione_ce: boolean | null
          partecipazione_ci: boolean | null
          pattuglia: string | null
          quota_censimento: boolean | null
          residenza: string | null
          ricevuta_censimento: boolean | null
          scheda_medica_ce: boolean | null
          scheda_medica_ci: boolean | null
          sesso: string | null
          stati_documenti: Json | null
          telefono_ragazzo: string | null
        }
        ComputedFields: never
        Insert: {
          attivo?: boolean | null
          codice_censimento?: string | null
          codice_fiscale?: string | null
          cognome: string
          data_nascita?: string | null
          foglio_privacy_firmato?: boolean | null
          genitore_1_codice_fiscale?: string | null
          genitore_1_email?: string | null
          genitore_1_nome?: string | null
          genitore_1_telefono?: string | null
          genitore_2_codice_fiscale?: string | null
          genitore_2_email?: string | null
          genitore_2_nome?: string | null
          genitore_2_telefono?: string | null
          id?: string
          importo_censimento?: number | null
          nome: string
          note_sanitarie?: string | null
          partecipazione_ce?: boolean | null
          partecipazione_ci?: boolean | null
          pattuglia?: string | null
          quota_censimento?: boolean | null
          residenza?: string | null
          ricevuta_censimento?: boolean | null
          scheda_medica_ce?: boolean | null
          scheda_medica_ci?: boolean | null
          sesso?: string | null
          stati_documenti?: Json | null
          telefono_ragazzo?: string | null
        }
        Update: {
          attivo?: boolean | null
          codice_censimento?: string | null
          codice_fiscale?: string | null
          cognome?: string
          data_nascita?: string | null
          foglio_privacy_firmato?: boolean | null
          genitore_1_codice_fiscale?: string | null
          genitore_1_email?: string | null
          genitore_1_nome?: string | null
          genitore_1_telefono?: string | null
          genitore_2_codice_fiscale?: string | null
          genitore_2_email?: string | null
          genitore_2_nome?: string | null
          genitore_2_telefono?: string | null
          id?: string
          importo_censimento?: number | null
          nome?: string
          note_sanitarie?: string | null
          partecipazione_ce?: boolean | null
          partecipazione_ci?: boolean | null
          pattuglia?: string | null
          quota_censimento?: boolean | null
          residenza?: string | null
          ricevuta_censimento?: boolean | null
          scheda_medica_ce?: boolean | null
          scheda_medica_ci?: boolean | null
          sesso?: string | null
          stati_documenti?: Json | null
          telefono_ragazzo?: string | null
        }
        Relationships: []
      }
      ragazzi_anni: {
        Row: {
          anno_scout: string
          attivo: boolean
          copied_from: string | null
          created_at: string
          ragazzo_id: string
          snapshot: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anno_scout: string
          attivo?: boolean
          copied_from?: string | null
          created_at?: string
          ragazzo_id: string
          snapshot: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          anno_scout?: string
          attivo?: boolean
          copied_from?: string | null
          created_at?: string
          ragazzo_id?: string
          snapshot?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ragazzi_anni_ragazzo_id_fkey"
            columns: ["ragazzo_id"]
            isOneToOne: false
            referencedRelation: "ragazzi"
            referencedColumns: ["id"]
          },
        ]
      }
      registro_spese: {
        Row: {
          anticipo_capi_id: string | null
          data: string | null
          foto_scontrino_url: string | null
          id: string
          importo: number
          metodo: string | null
          momento_anno: string | null
          note: string | null
          numero_operazione: number
          partecipazione_evento_id: string | null
          quota_mensile_id: string | null
          ragazzo_id: string | null
          ricevuta_presente: boolean | null
          riferimento_censimento_anno: string | null
          riferimento_quota: string | null
          rimborso_id: string | null
          tipo_movimento: string | null
          voce_spesa: string | null
        }
        ComputedFields: never
        Insert: {
          anticipo_capi_id?: string | null
          data?: string | null
          foto_scontrino_url?: string | null
          id?: string
          importo: number
          metodo?: string | null
          momento_anno?: string | null
          note?: string | null
          numero_operazione?: number
          partecipazione_evento_id?: string | null
          quota_mensile_id?: string | null
          ragazzo_id?: string | null
          ricevuta_presente?: boolean | null
          riferimento_censimento_anno?: string | null
          riferimento_quota?: string | null
          rimborso_id?: string | null
          tipo_movimento?: string | null
          voce_spesa?: string | null
        }
        Update: {
          anticipo_capi_id?: string | null
          data?: string | null
          foto_scontrino_url?: string | null
          id?: string
          importo?: number
          metodo?: string | null
          momento_anno?: string | null
          note?: string | null
          numero_operazione?: number
          partecipazione_evento_id?: string | null
          quota_mensile_id?: string | null
          ragazzo_id?: string | null
          ricevuta_presente?: boolean | null
          riferimento_censimento_anno?: string | null
          riferimento_quota?: string | null
          rimborso_id?: string | null
          tipo_movimento?: string | null
          voce_spesa?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registro_spese_anticipo_capi_id_fkey"
            columns: ["anticipo_capi_id"]
            isOneToOne: false
            referencedRelation: "anticipi_capi"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_spese_partecipazione_evento_id_fkey"
            columns: ["partecipazione_evento_id"]
            isOneToOne: false
            referencedRelation: "partecipazioni_eventi"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_spese_quota_mensile_id_fkey"
            columns: ["quota_mensile_id"]
            isOneToOne: false
            referencedRelation: "quote_mensili"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_spese_ragazzo_id_fkey"
            columns: ["ragazzo_id"]
            isOneToOne: false
            referencedRelation: "ragazzi"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registro_spese_rimborso_id_fkey"
            columns: ["rimborso_id"]
            isOneToOne: true
            referencedRelation: "rimborsi"
            referencedColumns: ["id"]
          },
        ]
      }
      restituzioni_capi: {
        Row: {
          created_at: string
          data: string
          id: string
          importo: number
          metodo: string
          movimento_id: string
          quota_id: string
          validated_by: string
          validated_by_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data: string
          id: string
          importo: number
          metodo: string
          movimento_id: string
          quota_id: string
          validated_by: string
          validated_by_name: string
        }
        Update: {
          created_at?: string
          data?: string
          id?: string
          importo?: number
          metodo?: string
          movimento_id?: string
          quota_id?: string
          validated_by?: string
          validated_by_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "restituzioni_capi_movimento_id_fkey"
            columns: ["movimento_id"]
            isOneToOne: true
            referencedRelation: "registro_spese"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "restituzioni_capi_quota_id_fkey"
            columns: ["quota_id"]
            isOneToOne: false
            referencedRelation: "quote_anticipi_capi"
            referencedColumns: ["id"]
          },
        ]
      }
      ricevute_config: {
        Row: {
          id: string
          valore: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id: string
          valore: NonNullable<Json>
        }
        Update: {
          id?: string
          valore?: NonNullable<Json>
        }
        Relationships: []
      }
      ricevute_emesse: {
        Row: {
          anno: string
          created_at: string
          created_by: string
          id: string
          numero: number
          pdf_path: string | null
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          anno: string
          created_at?: string
          created_by: string
          id?: string
          numero: number
          pdf_path?: string | null
          snapshot: NonNullable<Json>
        }
        Update: {
          anno?: string
          created_at?: string
          created_by?: string
          id?: string
          numero?: number
          pdf_path?: string | null
          snapshot?: NonNullable<Json>
        }
        Relationships: []
      }
      ricevute_invio: {
        Row: {
          email: string
          message_id: string | null
          ricevuta_id: string
          stato: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          email: string
          message_id?: string | null
          ricevuta_id: string
          stato: string
          updated_at?: string
        }
        Update: {
          email?: string
          message_id?: string | null
          ricevuta_id?: string
          stato?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ricevute_invio_ricevuta_id_fkey"
            columns: ["ricevuta_id"]
            isOneToOne: true
            referencedRelation: "ricevute_emesse"
            referencedColumns: ["id"]
          },
        ]
      }
      ricevute_movimenti: {
        Row: {
          movimento_id: string
          ricevuta_id: string
        }
        ComputedFields: never
        Insert: {
          movimento_id: string
          ricevuta_id: string
        }
        Update: {
          movimento_id?: string
          ricevuta_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ricevute_movimenti_ricevuta_id_fkey"
            columns: ["ricevuta_id"]
            isOneToOne: false
            referencedRelation: "ricevute_emesse"
            referencedColumns: ["id"]
          },
        ]
      }
      rimborsi: {
        Row: {
          anno_scout: string
          beneficiary_id: string
          beneficiary_name: string
          cancelled_at: string | null
          cancelled_by: string | null
          categoria: string
          created_at: string
          created_by: string
          created_by_name: string
          data_rimborso: string | null
          data_spesa: string
          file_name: string | null
          file_path: string | null
          fingerprint: string
          id: string
          importo: number
          metodo_rimborso: string | null
          momento_anno: string
          movimento_id: string | null
          note: string
          stato: string
          validated_at: string | null
          validated_by: string | null
          validated_by_name: string | null
        }
        ComputedFields: never
        Insert: {
          anno_scout: string
          beneficiary_id: string
          beneficiary_name: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          categoria: string
          created_at?: string
          created_by: string
          created_by_name: string
          data_rimborso?: string | null
          data_spesa: string
          file_name?: string | null
          file_path?: string | null
          fingerprint: string
          id: string
          importo: number
          metodo_rimborso?: string | null
          momento_anno: string
          movimento_id?: string | null
          note?: string
          stato?: string
          validated_at?: string | null
          validated_by?: string | null
          validated_by_name?: string | null
        }
        Update: {
          anno_scout?: string
          beneficiary_id?: string
          beneficiary_name?: string
          cancelled_at?: string | null
          cancelled_by?: string | null
          categoria?: string
          created_at?: string
          created_by?: string
          created_by_name?: string
          data_rimborso?: string | null
          data_spesa?: string
          file_name?: string | null
          file_path?: string | null
          fingerprint?: string
          id?: string
          importo?: number
          metodo_rimborso?: string | null
          momento_anno?: string
          movimento_id?: string | null
          note?: string
          stato?: string
          validated_at?: string | null
          validated_by?: string | null
          validated_by_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "rimborsi_movimento_id_fkey"
            columns: ["movimento_id"]
            isOneToOne: true
            referencedRelation: "registro_spese"
            referencedColumns: ["id"]
          },
        ]
      }
      riunioni_reparto: {
        Row: {
          anno_scout: string
          created_at: string
          created_by: string
          data: string
          id: string
          note: string
          titolo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anno_scout: string
          created_at?: string
          created_by: string
          data: string
          id?: string
          note?: string
          titolo: string
          updated_at?: string
        }
        Update: {
          anno_scout?: string
          created_at?: string
          created_by?: string
          data?: string
          id?: string
          note?: string
          titolo?: string
          updated_at?: string
        }
        Relationships: []
      }
      roster_anni: {
        Row: {
          anno_scout: string
          copied_from: string | null
          created_at: string
        }
        ComputedFields: never
        Insert: {
          anno_scout: string
          copied_from?: string | null
          created_at?: string
        }
        Update: {
          anno_scout?: string
          copied_from?: string | null
          created_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      attach_payment_proof: {
        Args: { p_ids: string[]; p_proof: Json }
        Returns: number
      }
      confirm_reimbursement: {
        Args: {
          p_actor: string
          p_actor_name: string
          p_date: string
          p_id: string
          p_method: string
        }
        Returns: string
      }
      create_staff_advance: {
        Args: {
          p_actor: string
          p_actor_name: string
          p_expense: Json
          p_shares: Json
        }
        Returns: string
      }
      ensure_roster_year: { Args: { p_year: string }; Returns: number }
      get_current_anno_scout: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      import_roster: { Args: { p_mode: string; p_rows: Json }; Returns: number }
      import_roster_year: {
        Args: { p_mode: string; p_rows: Json; p_year: string }
        Returns: number
      }
      is_scout_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      issue_payment_receipt: {
        Args: { p_actor: string; p_ids: string[]; p_snapshot: Json }
        Returns: Json
      }
      record_staff_return: {
        Args: {
          p_actor: string
          p_actor_name: string
          p_amount: number
          p_date: string
          p_id: string
          p_method: string
          p_quota: string
        }
        Returns: string
      }
      reset_year_data: {
        Args: { p_target: string; p_year: string }
        Returns: Json
      }
      write_annual_boy: {
        Args: {
          p_census_date?: string
          p_census_method?: string
          p_changes: Json
          p_id: string | null
          p_year: string
        }
        Returns: Json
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
