// Gegenereerd met `npm run types:db` uit de lokale database (de migraties). Niet met de hand wijzigen: de poort
// maakt dit bestand opnieuw en keurt een verschil af (scripts/controleer-dbtypen.ts).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      aanwezigheid: {
        Row: {
          aangevinkt_op: string;
          activiteit_id: string;
          door_lid_id: string | null;
          lid_id: string;
          moment: string;
        };
        ComputedFields: never;
        Insert: {
          aangevinkt_op?: string;
          activiteit_id: string;
          door_lid_id?: string | null;
          lid_id: string;
          moment: string;
        };
        Update: {
          aangevinkt_op?: string;
          activiteit_id?: string;
          door_lid_id?: string | null;
          lid_id?: string;
          moment?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'aanwezigheid_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'aanwezigheid_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'mijn_activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'aanwezigheid_door_lid_id_fkey';
            columns: ['door_lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'aanwezigheid_lid_id_fkey';
            columns: ['lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
        ];
      };
      activiteit_groep: {
        Row: {
          activiteit_id: string;
          groep_id: string;
        };
        ComputedFields: never;
        Insert: {
          activiteit_id: string;
          groep_id: string;
        };
        Update: {
          activiteit_id?: string;
          groep_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'activiteit_groep_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activiteit_groep_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'mijn_activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activiteit_groep_groep_id_fkey';
            columns: ['groep_id'];
            isOneToOne: false;
            referencedRelation: 'groepen';
            referencedColumns: ['id'];
          },
        ];
      };
      activiteiten: {
        Row: {
          aangemaakt: string;
          afmeld_deadline: string | null;
          afmeld_deadline_aanhang: string | null;
          bak_actief: boolean;
          begint_om: string;
          bijgewerkt: string;
          bron_activiteit_id: string | null;
          bus_locatie: string | null;
          bus_vertrektijd: string | null;
          datum: string;
          eindigt_om: string;
          eindtijd: string | null;
          extern: boolean;
          geen_vaste_tijd: boolean;
          id: string;
          locatie: string | null;
          min_aanwezigen: number | null;
          naam: string;
          notitie: string | null;
          seizoen: number;
          starttijd: string | null;
          status: string;
          type: string;
          vereniging_id: string;
          versie: number;
          verzameltijd: string | null;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          afmeld_deadline?: string | null;
          afmeld_deadline_aanhang?: string | null;
          bak_actief?: boolean;
          begint_om?: never;
          bijgewerkt?: string;
          bron_activiteit_id?: string | null;
          bus_locatie?: string | null;
          bus_vertrektijd?: string | null;
          datum: string;
          eindigt_om?: never;
          eindtijd?: string | null;
          extern?: boolean;
          geen_vaste_tijd?: boolean;
          id?: string;
          locatie?: string | null;
          min_aanwezigen?: number | null;
          naam: string;
          notitie?: string | null;
          seizoen?: never;
          starttijd?: string | null;
          status?: string;
          type?: string;
          vereniging_id?: string;
          versie?: number;
          verzameltijd?: string | null;
        };
        Update: {
          aangemaakt?: string;
          afmeld_deadline?: string | null;
          afmeld_deadline_aanhang?: string | null;
          bak_actief?: boolean;
          begint_om?: never;
          bijgewerkt?: string;
          bron_activiteit_id?: string | null;
          bus_locatie?: string | null;
          bus_vertrektijd?: string | null;
          datum?: string;
          eindigt_om?: never;
          eindtijd?: string | null;
          extern?: boolean;
          geen_vaste_tijd?: boolean;
          id?: string;
          locatie?: string | null;
          min_aanwezigen?: number | null;
          naam?: string;
          notitie?: string | null;
          seizoen?: never;
          starttijd?: string | null;
          status?: string;
          type?: string;
          vereniging_id?: string;
          versie?: number;
          verzameltijd?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'activiteiten_bron_activiteit_id_fkey';
            columns: ['bron_activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activiteiten_bron_activiteit_id_fkey';
            columns: ['bron_activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'mijn_activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activiteiten_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      afmeldingen: {
        Row: {
          aangemaakt: string;
          activiteit_id: string;
          door_overname: boolean;
          id: string;
          lid_id: string;
          toelichting: string | null;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          activiteit_id: string;
          door_overname?: boolean;
          id?: string;
          lid_id: string;
          toelichting?: string | null;
        };
        Update: {
          aangemaakt?: string;
          activiteit_id?: string;
          door_overname?: boolean;
          id?: string;
          lid_id?: string;
          toelichting?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'afmeldingen_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'afmeldingen_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'mijn_activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'afmeldingen_lid_id_fkey';
            columns: ['lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
        ];
      };
      agenda_koppelingen: {
        Row: {
          aangemaakt: string;
          alleen_diensten: boolean | null;
          laatst_opgehaald: string | null;
          lid_id: string;
          token: string;
          versie: number;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          alleen_diensten?: boolean | null;
          laatst_opgehaald?: string | null;
          lid_id: string;
          token: string;
          versie?: number;
        };
        Update: {
          aangemaakt?: string;
          alleen_diensten?: boolean | null;
          laatst_opgehaald?: string | null;
          lid_id?: string;
          token?: string;
          versie?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'agenda_koppelingen_lid_id_fkey';
            columns: ['lid_id'];
            isOneToOne: true;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
        ];
      };
      berichten: {
        Row: {
          aangemaakt: string;
          activiteit_datum: string;
          activiteit_id: string | null;
          activiteit_naam: string;
          claim_tot: string | null;
          fout: string | null;
          id: number;
          lid_id: string;
          pogingen: number;
          status: string;
          tekst: string;
          vereniging_id: string;
          verstuurd_op: string | null;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          activiteit_datum: string;
          activiteit_id?: string | null;
          activiteit_naam: string;
          claim_tot?: string | null;
          fout?: string | null;
          id?: never;
          lid_id: string;
          pogingen?: number;
          status?: string;
          tekst: string;
          vereniging_id?: string;
          verstuurd_op?: string | null;
        };
        Update: {
          aangemaakt?: string;
          activiteit_datum?: string;
          activiteit_id?: string | null;
          activiteit_naam?: string;
          claim_tot?: string | null;
          fout?: string | null;
          id?: never;
          lid_id?: string;
          pogingen?: number;
          status?: string;
          tekst?: string;
          vereniging_id?: string;
          verstuurd_op?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'berichten_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'berichten_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'mijn_activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'berichten_lid_id_fkey';
            columns: ['lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'berichten_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      berichten_voor: {
        Row: {
          activiteit_id: string;
          groepen: string[] | null;
          nieuw: boolean;
          txid: number;
          vereniging_id: string;
          voor: Json | null;
        };
        ComputedFields: never;
        Insert: {
          activiteit_id: string;
          groepen?: string[] | null;
          nieuw: boolean;
          txid: number;
          vereniging_id?: string;
          voor?: Json | null;
        };
        Update: {
          activiteit_id?: string;
          groepen?: string[] | null;
          nieuw?: boolean;
          txid?: number;
          vereniging_id?: string;
          voor?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'berichten_voor_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      bulk_aanmaken: {
        Row: {
          aangemaakt: string;
          aanmaak_id: string;
          activiteit_ids: string[];
          door_lid_id: string | null;
          vereniging_id: string;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          aanmaak_id: string;
          activiteit_ids: string[];
          door_lid_id?: string | null;
          vereniging_id?: string;
        };
        Update: {
          aangemaakt?: string;
          aanmaak_id?: string;
          activiteit_ids?: string[];
          door_lid_id?: string | null;
          vereniging_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'bulk_aanmaken_door_lid_id_fkey';
            columns: ['door_lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'bulk_aanmaken_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      groepen: {
        Row: {
          aanhang: boolean;
          bezettingsregels: boolean;
          id: string;
          naam: string;
          vereniging_id: string;
          volgorde: number;
        };
        ComputedFields: never;
        Insert: {
          aanhang?: boolean;
          bezettingsregels?: boolean;
          id?: string;
          naam: string;
          vereniging_id?: string;
          volgorde: number;
        };
        Update: {
          aanhang?: boolean;
          bezettingsregels?: boolean;
          id?: string;
          naam?: string;
          vereniging_id?: string;
          volgorde?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'groepen_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      leden: {
        Row: {
          aangemaakt: string;
          achternaam: string;
          actief: boolean;
          alleen_beheer: boolean;
          auth_user_id: string | null;
          id: string;
          type: string;
          vereniging_id: string;
          voornaam: string;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          achternaam: string;
          actief?: boolean;
          alleen_beheer?: boolean;
          auth_user_id?: string | null;
          id?: string;
          type: string;
          vereniging_id?: string;
          voornaam: string;
        };
        Update: {
          aangemaakt?: string;
          achternaam?: string;
          actief?: boolean;
          alleen_beheer?: boolean;
          auth_user_id?: string | null;
          id?: string;
          type?: string;
          vereniging_id?: string;
          voornaam?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'leden_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      leden_prive: {
        Row: {
          beheerder_sinds: string | null;
          email: string;
          is_admin: boolean;
          lid_id: string;
          mag_bob: boolean;
          mag_eindverantw: boolean;
          telefoon: string | null;
        };
        ComputedFields: never;
        Insert: {
          beheerder_sinds?: string | null;
          email: string;
          is_admin?: boolean;
          lid_id: string;
          mag_bob?: boolean;
          mag_eindverantw?: boolean;
          telefoon?: string | null;
        };
        Update: {
          beheerder_sinds?: string | null;
          email?: string;
          is_admin?: boolean;
          lid_id?: string;
          mag_bob?: boolean;
          mag_eindverantw?: boolean;
          telefoon?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'leden_prive_lid_id_fkey';
            columns: ['lid_id'];
            isOneToOne: true;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
        ];
      };
      lid_groep: {
        Row: {
          groep_id: string;
          lid_id: string;
        };
        ComputedFields: never;
        Insert: {
          groep_id: string;
          lid_id: string;
        };
        Update: {
          groep_id?: string;
          lid_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'lid_groep_groep_id_fkey';
            columns: ['groep_id'];
            isOneToOne: false;
            referencedRelation: 'groepen';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'lid_groep_lid_id_fkey';
            columns: ['lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
        ];
      };
      lid_uitnodigingen: {
        Row: {
          aangemaakt: string;
          claim_tot: string | null;
          door_lid_id: string | null;
          fout: string | null;
          id: number;
          lid_id: string;
          pogingen: number;
          soort: string;
          status: string;
          vereniging_id: string;
          verstuurd_op: string | null;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          claim_tot?: string | null;
          door_lid_id?: string | null;
          fout?: string | null;
          id?: never;
          lid_id: string;
          pogingen?: number;
          soort?: string;
          status?: string;
          vereniging_id?: string;
          verstuurd_op?: string | null;
        };
        Update: {
          aangemaakt?: string;
          claim_tot?: string | null;
          door_lid_id?: string | null;
          fout?: string | null;
          id?: never;
          lid_id?: string;
          pogingen?: number;
          soort?: string;
          status?: string;
          vereniging_id?: string;
          verstuurd_op?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'lid_uitnodigingen_door_lid_id_fkey';
            columns: ['door_lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'lid_uitnodigingen_lid_id_fkey';
            columns: ['lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'lid_uitnodigingen_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      oud_papier_aangemaakt: {
        Row: {
          aangemaakt: string;
          datum: string;
          vereniging_id: string;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          datum: string;
          vereniging_id?: string;
        };
        Update: {
          aangemaakt?: string;
          datum?: string;
          vereniging_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'oud_papier_aangemaakt_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      oud_papier_herinneringen: {
        Row: {
          aangemaakt: string;
          activiteit_id: string;
          fout: string | null;
          lid_id: string;
          status: string;
          vereniging_id: string;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string;
          activiteit_id: string;
          fout?: string | null;
          lid_id: string;
          status?: string;
          vereniging_id?: string;
        };
        Update: {
          aangemaakt?: string;
          activiteit_id?: string;
          fout?: string | null;
          lid_id?: string;
          status?: string;
          vereniging_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'oud_papier_herinneringen_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'oud_papier_herinneringen_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'mijn_activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'oud_papier_herinneringen_lid_id_fkey';
            columns: ['lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'oud_papier_herinneringen_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      rol_slots: {
        Row: {
          activiteit_id: string;
          bezetter_id: string | null;
          id: string;
          plek_label: string | null;
          rol_type: string;
          volgorde: number;
        };
        ComputedFields: never;
        Insert: {
          activiteit_id: string;
          bezetter_id?: string | null;
          id?: string;
          plek_label?: string | null;
          rol_type: string;
          volgorde?: number;
        };
        Update: {
          activiteit_id?: string;
          bezetter_id?: string | null;
          id?: string;
          plek_label?: string | null;
          rol_type?: string;
          volgorde?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'rol_slots_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rol_slots_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'mijn_activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rol_slots_bezetter_id_fkey';
            columns: ['bezetter_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rol_slots_rol_type_fkey';
            columns: ['rol_type'];
            isOneToOne: false;
            referencedRelation: 'roltypen';
            referencedColumns: ['code'];
          },
        ];
      };
      roltypen: {
        Row: {
          alleen_admin: boolean;
          code: string;
          naam: string;
          ruilbaar_door_lid: boolean;
          toevoegbaar: boolean;
          volgorde: number;
        };
        ComputedFields: never;
        Insert: {
          alleen_admin: boolean;
          code: string;
          naam: string;
          ruilbaar_door_lid: boolean;
          toevoegbaar?: boolean;
          volgorde: number;
        };
        Update: {
          alleen_admin?: boolean;
          code?: string;
          naam?: string;
          ruilbaar_door_lid?: boolean;
          toevoegbaar?: boolean;
          volgorde?: number;
        };
        Relationships: [];
      };
      verenigingen: {
        Row: {
          id: string;
          naam: string;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          naam: string;
        };
        Update: {
          id?: string;
          naam?: string;
        };
        Relationships: [];
      };
      verenigingsinstellingen: {
        Row: {
          bus_vertrekplaats: string | null;
          vereniging_id: string;
        };
        ComputedFields: never;
        Insert: {
          bus_vertrekplaats?: string | null;
          vereniging_id?: string;
        };
        Update: {
          bus_vertrekplaats?: string | null;
          vereniging_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'verenigingsinstellingen_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: true;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
      wijzigingen_log: {
        Row: {
          actie: string;
          door_lid_id: string | null;
          id: number;
          moment: string;
          omschrijving: string;
          rij_id: string | null;
          tabel: string;
          vereniging_id: string;
        };
        ComputedFields: never;
        Insert: {
          actie: string;
          door_lid_id?: string | null;
          id?: never;
          moment?: string;
          omschrijving: string;
          rij_id?: string | null;
          tabel: string;
          vereniging_id?: string;
        };
        Update: {
          actie?: string;
          door_lid_id?: string | null;
          id?: never;
          moment?: string;
          omschrijving?: string;
          rij_id?: string | null;
          tabel?: string;
          vereniging_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'wijzigingen_log_door_lid_id_fkey';
            columns: ['door_lid_id'];
            isOneToOne: false;
            referencedRelation: 'leden';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'wijzigingen_log_vereniging_id_fkey';
            columns: ['vereniging_id'];
            isOneToOne: false;
            referencedRelation: 'verenigingen';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      mijn_activiteiten: {
        Row: {
          aangemaakt: string;
          afmeld_deadline: string | null;
          bak_actief: boolean;
          begint_om: string;
          bijgewerkt: string;
          bus_locatie: string | null;
          bus_vertrektijd: string | null;
          datum: string;
          eindigt_om: string;
          eindtijd: string | null;
          id: string;
          locatie: string | null;
          min_aanwezigen: number | null;
          naam: string;
          notitie: string | null;
          seizoen: number;
          starttijd: string | null;
          status: string;
          type: string;
          verzameltijd: string | null;
        };
        ComputedFields: never;
        Insert: {
          aangemaakt?: string | null;
          afmeld_deadline?: string | null;
          bak_actief?: boolean | null;
          begint_om?: string | null;
          bijgewerkt?: string | null;
          bus_locatie?: string | null;
          bus_vertrektijd?: string | null;
          datum?: string | null;
          eindigt_om?: string | null;
          eindtijd?: string | null;
          id?: string | null;
          locatie?: string | null;
          min_aanwezigen?: number | null;
          naam?: string | null;
          notitie?: string | null;
          seizoen?: number | null;
          starttijd?: string | null;
          status?: string | null;
          type?: string | null;
          verzameltijd?: string | null;
        };
        Update: {
          aangemaakt?: string | null;
          afmeld_deadline?: string | null;
          bak_actief?: boolean | null;
          begint_om?: string | null;
          bijgewerkt?: string | null;
          bus_locatie?: string | null;
          bus_vertrektijd?: string | null;
          datum?: string | null;
          eindigt_om?: string | null;
          eindtijd?: string | null;
          id?: string | null;
          locatie?: string | null;
          min_aanwezigen?: number | null;
          naam?: string | null;
          notitie?: string | null;
          seizoen?: number | null;
          starttijd?: string | null;
          status?: string | null;
          type?: string | null;
          verzameltijd?: string | null;
        };
        Relationships: [];
      };
      mijn_diensten: {
        Row: {
          activiteit_id: string;
          begint_om: string;
          datum: string;
          eindigt_om: string;
          eindtijd: string | null;
          locatie: string | null;
          naam: string;
          rol_slot_id: string;
          rol_type: string;
          ruilbaar: boolean;
          seizoen: number;
          starttijd: string | null;
          verzameltijd: string | null;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'rol_slots_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rol_slots_activiteit_id_fkey';
            columns: ['activiteit_id'];
            isOneToOne: false;
            referencedRelation: 'mijn_activiteiten';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'rol_slots_rol_type_fkey';
            columns: ['rol_type'];
            isOneToOne: false;
            referencedRelation: 'roltypen';
            referencedColumns: ['code'];
          },
        ];
      };
    };
    Functions: {
      aanwezig_zetten: {
        Args: { p_aanwezig: boolean; p_activiteit_id: string; p_lid_id: string; p_moment: string };
        Returns: undefined;
      };
      aanwezigheid_lezen: {
        Args: { p_activiteit_id: string };
        Returns: {
          aanwezig: boolean;
          achternaam: string;
          extern: boolean;
          heen: boolean;
          lid_id: string;
          rol: string;
          terug: boolean;
          voornaam: string;
        }[];
      };
      activiteit_opslaan: {
        Args: {
          p_activiteit_id?: string;
          p_publiceren?: boolean;
          p_velden?: Json;
          p_verwachte_versie?: number;
          p_wijzigingen?: Json;
        };
        Returns: Json;
      };
      activiteit_opslaan_met_bak: {
        Args: {
          p_activiteit_id?: string;
          p_bak?: Json;
          p_publiceren?: boolean;
          p_velden?: Json;
          p_verwachte_versie?: number;
          p_wijzigingen?: Json;
        };
        Returns: Json;
      };
      activiteit_verwijderen: { Args: { p_activiteit_id: string }; Returns: Json };
      activiteiten_bulk_aanmaken: { Args: { p_aanmaak_id: string; p_regels: Json }; Returns: Json };
      activiteiten_bulk_wijzigen: {
        Args: {
          p_activiteiten: Json;
          p_eindverantwoordelijke?: string;
          p_publiceren?: boolean;
          p_velden?: Json;
        };
        Returns: Json;
      };
      afmelding_zetten: {
        Args: { p_activiteit_id: string; p_afgemeld: boolean; p_lid_id: string };
        Returns: undefined;
      };
      afmeldingen_lezen: {
        Args: { p_activiteit_id: string };
        Returns: {
          achternaam: string;
          afgemeld: boolean;
          lid_id: string;
          plek: string;
          voornaam: string;
        }[];
      };
      agenda_feed: { Args: { p_alleen_diensten?: boolean; p_token: string }; Returns: Json };
      agenda_koppeling: { Args: Record<PropertyKey, never>; Returns: Json };
      agenda_token_vernieuwen: { Args: Record<PropertyKey, never>; Returns: Json };
      beheerder_bevestigen: { Args: { p_app_id: string; p_lid_id: string }; Returns: Json };
      beheerder_intrekken: { Args: { p_lid_id: string }; Returns: Json };
      beheerder_kandidaten: {
        Args: Record<PropertyKey, never>;
        Returns: {
          achternaam: string;
          lid_id: string;
          voornaam: string;
        }[];
      };
      beheerder_maken: { Args: { p_lid_id: string }; Returns: Json };
      beheerders_lijst: {
        Args: Record<PropertyKey, never>;
        Returns: {
          aantal_apps: number;
          achternaam: string;
          app_id: string;
          app_ingesteld: string;
          app_naam: string;
          beheerder_sinds: string;
          is_ik: boolean;
          lid_id: string;
          status: string;
          voornaam: string;
        }[];
      };
      beheeroverzicht: {
        Args: Record<PropertyKey, never>;
        Returns: {
          aanwezigen: number;
          aanwezigen_raad: number;
          activiteit_id: string;
          alleen_groepen: boolean;
          datum: string;
          eindtijd_ontbreekt: boolean;
          eindverantwoordelijke_ontbreekt: boolean;
          lege_plekken: number;
          lege_plekken_per_rol: Json;
          locatie_ontbreekt: boolean;
          min_aanwezigen: number;
          naam: string;
          starttijd_ontbreekt: boolean;
          status: string;
        }[];
      };
      beheerstatus: { Args: Record<PropertyKey, never>; Returns: string };
      beschikbare_vervangers: {
        Args: { p_activiteit_id: string };
        Returns: {
          achternaam: string;
          beschikbaar: boolean;
          lid_id: string;
          reden: string;
          voornaam: string;
        }[];
      };
      claim_berichten: {
        Args: { p_claim_minuten?: number; p_max_groepen?: number };
        Returns: {
          aangemaakt: string;
          activiteit_datum: string;
          activiteit_id: string | null;
          activiteit_naam: string;
          claim_tot: string | null;
          fout: string | null;
          id: number;
          lid_id: string;
          pogingen: number;
          status: string;
          tekst: string;
          vereniging_id: string;
          verstuurd_op: string | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'berichten';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_uitnodigingen: {
        Args: { p_claim_minuten?: number; p_max?: number };
        Returns: {
          account_email: string;
          account_id: string;
          email: string;
          id: number;
          lid_id: string;
          soort: string;
          voornaam: string;
        }[];
      };
      concept_verwijderen: { Args: { p_activiteit_id: string }; Returns: Json };
      contact_eindverantwoordelijke: {
        Args: { p_activiteit: string };
        Returns: {
          achternaam: string;
          telefoon: string;
          voornaam: string;
        }[];
      };
      dienst_overnemen: { Args: { p_activiteit_id: string; p_lid_id: string; p_rol: string }; Returns: Json };
      herinneringen_klaarzetten: { Args: { p_na_dagen?: number }; Returns: number };
      huidig_seizoen: { Args: Record<PropertyKey, never>; Returns: number };
      leden_beheer_lijst: {
        Args: Record<PropertyKey, never>;
        Returns: {
          account_sinds: string;
          achternaam: string;
          actief: boolean;
          groepen: string[];
          inactief_sinds: string;
          is_beheerder: boolean;
          lid_id: string;
          ooit_ingelogd: boolean;
          voornaam: string;
        }[];
      };
      leden_importeren: { Args: { p_proef?: boolean; p_regels: Json }; Returns: Json };
      leden_uitnodigingen: {
        Args: Record<PropertyKey, never>;
        Returns: {
          aangemaakt: string;
          lid_id: string;
          soort: string;
          status: string;
          verstuurd_op: string;
        }[];
      };
      lid_actief_zetten: { Args: { p_lid_id: string }; Returns: Json };
      lid_adres_corrigeren: { Args: { p_email: string; p_lid_id: string }; Returns: Json };
      lid_beheer_lezen: { Args: { p_lid_id: string }; Returns: Json };
      lid_inactief_zetten: { Args: { p_lid_id: string }; Returns: Json };
      lid_opslaan: {
        Args: {
          p_groepen: string[];
          p_lid_id: string;
          p_mag_bob: boolean;
          p_mag_eindverantw: boolean;
          p_telefoon: string;
        };
        Returns: Json;
      };
      lid_toevoegen: {
        Args: {
          p_achternaam: string;
          p_email: string;
          p_groepen: string[];
          p_mag_bob?: boolean;
          p_mag_eindverantw?: boolean;
          p_telefoon: string;
          p_voornaam: string;
        };
        Returns: Json;
      };
      lid_uitnodiging_opnieuw: { Args: { p_lid_id: string }; Returns: Json };
      meld_af: { Args: { p_activiteit_id: string; p_toelichting?: string }; Returns: Json };
      oud_papier_aanmaken: { Args: { p_maanden?: number; p_vandaag?: string }; Returns: number };
      oud_papier_aanvullen: { Args: { p_proef?: boolean }; Returns: Json };
      oud_papier_herinneringen_claimen: {
        Args: { p_dagen?: number };
        Returns: {
          activiteit_id: string;
          datum: string;
          email: string;
          lid_id: string;
          locatie: string;
          tijd: string;
          voornaam: string;
        }[];
      };
      oud_papier_herinneringen_voorbeeld: {
        Args: { p_dagen?: number };
        Returns: {
          activiteit_id: string;
          datum: string;
          email: string;
          lid_id: string;
          locatie: string;
          tijd: string;
          voornaam: string;
        }[];
      };
      oud_papier_schema_importeren: { Args: { p_proef?: boolean; p_regels: Json }; Returns: Json };
      oud_papier_standaard_zetten: { Args: { p_locatie?: string; p_starttijd?: string }; Returns: number };
      ruil_dienst: { Args: { p_rol_slot_id: string; p_vervanger_id: string }; Returns: Json };
      trek_afmelding_in: { Args: { p_activiteit_id: string }; Returns: Json };
      uitnodiging_afronden: {
        Args: { p_auth_user_id?: string; p_fout?: string; p_id: number; p_status: string };
        Returns: undefined;
      };
      wie_komt_er: {
        Args: { p_activiteit_id: string };
        Returns: {
          achternaam: string;
          komt: boolean;
          lid_id: string;
          voornaam: string;
        }[];
      };
      wijzigingen_lezen: {
        Args: { p_aantal?: number; p_soort?: string; p_voor_id?: number };
        Returns: {
          doel_id: string;
          doel_soort: string;
          door: string;
          id: number;
          moment: string;
          omschrijving: string;
        }[];
      };
      zet_eigen_telefoon: { Args: { p_telefoon: string }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
