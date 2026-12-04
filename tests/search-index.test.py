import datetime as dt
import importlib.util
from pathlib import Path
import unittest

spec=importlib.util.spec_from_file_location('builder',Path(__file__).resolve().parents[1]/'tools'/'build-search-index.py')
builder=importlib.util.module_from_spec(spec);spec.loader.exec_module(builder)

class IndexTests(unittest.TestCase):
    def item(self,extra='',visibility='visible',url='https://www.elektroenergy.sk/x/'):
        return '<SHOPITEM><NAME>Svietidlo</NAME><CODE>X</CODE><VISIBILITY>'+visibility+'</VISIBILITY><VISIBLE>1</VISIBLE><ORIG_URL>'+url+'</ORIG_URL><PRICE_VAT>10</PRICE_VAT><CURRENCY>EUR</CURRENCY><STOCK><AMOUNT>0</AMOUNT></STOCK><INTERNAL_NOTE>do-not-expose-this</INTERNAL_NOTE><PURCHASE_PRICE>3</PURCHASE_PRICE>'+extra+'</SHOPITEM>'
    def test_allowlist_and_html(self):
        body=('<SHOP>'+self.item('<DESCRIPTION>&lt;style&gt;css-test&lt;/style&gt;&lt;p&gt;Teplá biela&lt;/p&gt;</DESCRIPTION>')+'</SHOP>').encode()
        feed,audit=builder.build('ee',body)
        self.assertEqual(set(feed['products'][0]),builder.ALLOWED)
        self.assertEqual(feed['products'][0]['description'],'Teplá biela')
        self.assertEqual(audit['internalNotesRemoved'],1)
        self.assertNotIn('do-not-expose-this',str(feed))
    def test_active_sale_dates(self):
        now=dt.datetime(2026,12,4,8,tzinfo=dt.timezone.utc)
        for end,wanted in [('2026-12-05 23:59:59',8),('2026-12-03 23:59:59',10)]:
            body=('<SHOP>'+self.item('<ACTION_PRICE>8</ACTION_PRICE><ACTION_PRICE_FROM>2026-12-01 00:00:00</ACTION_PRICE_FROM><ACTION_PRICE_UNTIL>'+end+'</ACTION_PRICE_UNTIL>')+'</SHOP>').encode()
            self.assertEqual(builder.build('ee',body,now)[0]['products'][0]['price'],wanted)
    def test_shop_boundary_hidden_and_external_entities(self):
        for body in ['<SHOP>'+self.item(visibility='hidden')+'</SHOP>','<SHOP>'+self.item(url='https://www.lightee.sk/x/')+'</SHOP>','<!DOCTYPE SHOP [<!ENTITY x SYSTEM "file:///x">]><SHOP/>']:
            with self.assertRaises(ValueError):builder.build('ee',body.encode())
    def test_duplicate_codes_are_rejected(self):
        with self.assertRaises(ValueError):builder.build('ee',('<SHOP>'+self.item()+self.item()+'</SHOP>').encode())
    def test_selling_quantities_are_public_but_never_inferred_from_unit_price_quantity(self):
        extra='<UNIT_OF_MEASURE><PACKAGE_AMOUNT>1</PACKAGE_AMOUNT><MEASURE_AMOUNT>8</MEASURE_AMOUNT><MEASURE_AMOUNT_UNIT>pcs</MEASURE_AMOUNT_UNIT></UNIT_OF_MEASURE>'
        row=builder.build('ee',('<SHOP>'+self.item(extra)+'</SHOP>').encode())[0]['products'][0]
        self.assertEqual(row['measureAmount'],8)
        self.assertIsNone(row['minOrder'])
        self.assertIsNone(row['orderStep'])
    def test_equivalent_facets_merge_but_different_physical_properties_do_not(self):
        self.assertEqual(builder.parameter('Farba','biely'),('Farba','Biela'))
        self.assertEqual(builder.parameter('Menovitý prúd','16A'),('Menovitý prúd','16 A'))
        self.assertEqual(builder.parameter('Krytie (IP)','ip 44'),('Krytie','IP44'))
        self.assertNotEqual(builder.parameter('Príkon','10W')[0],builder.parameter('Výkon','10W')[0])
    def test_last_good_public_data_preserves_age_and_rejects_stale_or_other_shop(self):
        import json
        now=dt.datetime(2026,12,4,8,tzinfo=dt.timezone.utc)
        data,_=builder.build('ee',('<SHOP>'+self.item()+'</SHOP>').encode(),now)
        restored,audit=builder.last_good('ee',json.dumps(data).encode(),now+dt.timedelta(hours=2))
        self.assertEqual(restored['generatedAt'],data['generatedAt'])
        self.assertTrue(audit['reusedLastGood'])
        for shop,when in [('lightee',now),('ee',now+dt.timedelta(hours=25))]:
            with self.assertRaises(ValueError):builder.last_good(shop,json.dumps(data).encode(),when)
    def test_last_good_rejects_unallowlisted_fields(self):
        import json
        data,_=builder.build('ee',('<SHOP>'+self.item()+'</SHOP>').encode())
        data['products'][0]['purchasePrice']=1
        with self.assertRaises(ValueError):builder.last_good('ee',json.dumps(data).encode())

if __name__=='__main__':unittest.main()
