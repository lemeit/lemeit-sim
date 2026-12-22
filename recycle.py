"""Recirculación estacionaria elemental: mezclador + divisor, sin reacción.
El lazo se corta temporalmente mediante una alimentación virtual y se resuelve
con DWSIM en cada iteración; el JSON y los resultados públicos conservan su topología.
No pretende resolver lazos generales, reactores ni sistemas dinámicos.
"""
import copy
import math
import time

class RecycleError(ValueError):
    pass

def simple_recycle_shape(graph):
    """Identifica exclusivamente F + R -> Mixer -> Splitter -> (P,R)."""
    nodes=graph.get('nodes', [])
    edges=graph.get('edges', [])
    if len(nodes)!=6 or len(edges)!=6 or not isinstance(nodes,list) or not isinstance(edges,list):
        return None
    by_id={n.get('id'):n for n in nodes if isinstance(n,dict)}
    if len(by_id)!=6:return None
    mixers=[n for n in nodes if n.get('type')=='Mixer']
    splitters=[n for n in nodes if n.get('type')=='Splitter']
    streams=[n for n in nodes if n.get('type')=='MaterialStream']
    if len(mixers)!=1 or len(splitters)!=1 or len(streams)!=4:return None
    mixer,splitter=mixers[0],splitters[0]
    def outgoing(ident):return [e for e in edges if e.get('from')==ident]
    def incoming(ident):return [e for e in edges if e.get('to')==ident]
    mo=outgoing(mixer['id']);si=incoming(splitter['id']);so=outgoing(splitter['id']);mi=incoming(mixer['id'])
    if len(mo)!=1 or len(si)!=1 or len(so)!=2 or len(mi)!=2:return None
    if {e.get('fromIndex',0) for e in so}!={0,1}:return None
    if {e.get('toIndex',0) for e in mi}!={0,1}:return None
    intermediate=by_id.get(mo[0]['to'])
    if intermediate not in streams or si[0].get('from')!=intermediate['id']:return None
    product=by_id.get(next(e for e in so if e.get('fromIndex',0)==0).get('to'))
    recycle=by_id.get(next(e for e in so if e.get('fromIndex',0)==1).get('to'))
    if product not in streams or recycle not in streams or product is recycle:return None
    if outgoing(product['id']) or incoming(product['id'])!=[next(e for e in so if e.get('fromIndex',0)==0)]:return None
    if len(outgoing(recycle['id']))!=1 or outgoing(recycle['id'])[0].get('to')!=mixer['id']:return None
    if len(incoming(recycle['id']))!=1 or incoming(recycle['id'])[0].get('from')!=splitter['id']:return None
    fresh_candidates=[e for e in mi if e.get('from')!=recycle['id']]
    if len(fresh_candidates)!=1:return None
    fresh=by_id.get(fresh_candidates[0].get('from'))
    if fresh not in streams or incoming(fresh['id']) or outgoing(fresh['id'])!=[fresh_candidates[0]]:return None
    if len({fresh['id'],intermediate['id'],product['id'],recycle['id']})!=4:return None
    if any(e.get('fromPort','out')!='out' or e.get('toPort','in')!='in' for e in edges):return None
    return {'mixer':mixer['id'],'splitter':splitter['id'],'fresh':fresh['id'],
            'mixed':intermediate['id'],'product':product['id'],'recycle':recycle['id']}


def solve_simple_recycle(graph,shape,solve_open,max_iterations=5):
    """Converge una corriente de corte y verifica masa, T, P y composición.
    solve_open(torn_graph) resuelve mediante el motor real y devuelve su salida habitual.
    """
    if graph.get('compounds')!=['Water'] or graph.get('model')!='Steam Tables (IAPWS-IF97)':
        raise RecycleError('Este primer reciclado está limitado a agua pura con IAPWS-IF97; otros sistemas quedan para una etapa posterior.')
    by_id={n['id']:n for n in graph['nodes']}
    fresh=by_id[shape['fresh']]
    splitter=by_id[shape['splitter']]
    split=float(splitter['split'])
    if not .05<=split<=.95:
        raise RecycleError('Para este primer reciclado, la fracción de producto debe estar entre 0,05 y 0,95.')
    if fresh.get('flow_basis','mass')!='mass' or fresh.get('composition_basis','mass')!='mass' or fresh.get('flash_spec','TP')!='TP':
        raise RecycleError('Este ejemplo de reciclado requiere alimentación en base másica, composición másica y especificación T-P.')
    feed_flow=float(fresh['mass_flow'])
    expected=feed_flow*(1-split)/split
    if expected>1000000:raise RecycleError('El reciclado calculado supera el límite de caudal.')
    torn=copy.deepcopy(graph)
    ids={n['id'] for n in torn['nodes']}
    guess_id='tearRecycle'
    while guess_id in ids:guess_id+='X'
    guessed=dict(fresh)
    guessed.update({'id':guess_id,'name':'Alimentación virtual de reciclado',
                    'x':by_id[shape['recycle']]['x'],'y':by_id[shape['recycle']]['y']+35,
                    'mass_flow':expected,'flow_basis':'mass','composition_basis':'mass','flash_spec':'TP'})
    torn['nodes'].append(guessed)
    edge=next(e for e in torn['edges'] if e['from']==shape['recycle'] and e['to']==shape['mixer'])
    edge['from']=guess_id
    last=None
    total_elapsed=0.0
    started=time.monotonic()
    for iteration in range(1,max_iterations+1):
        if time.monotonic()-started>40:
            raise RecycleError('El reciclado excedió los 40 segundos de cómputo. Revisá las condiciones.')
        result=solve_open(torn)
        total_elapsed+=float(result.get('elapsed_s',0))
        if not isinstance(result,dict) or shape['recycle'] not in result.get('streams',{}):
            raise RecycleError('DWSIM no devolvió los datos de la corriente reciclada.')
        actual=result['streams'][shape['recycle']]
        mass=float(actual['mass_flow_kg_s'])
        temp=float(actual['temperature_K'])-273.15
        pressure=float(actual['pressure_Pa'])/1000
        fractions={c:float(actual['phases'][0]['compounds'][c]['mass_fraction']) for c in graph['compounds']}
        if any(not math.isfinite(value) for value in (mass,temp,pressure,*fractions.values())):
            raise RecycleError('DWSIM devolvió valores no finitos en el reciclado.')
        if mass<=0 or pressure<=0 or abs(sum(fractions.values())-1)>1e-5:
            raise RecycleError('Estado físico inválido en la corriente reciclada.')
        mass_error=abs(mass-guessed['mass_flow'])
        temperature_error=abs(temp-guessed['temperature_C'])
        pressure_error=abs(pressure-guessed['pressure_kPa'])
        composition_error=max(abs(fractions[c]-guessed['composition'][c]) for c in fractions)
        last=(mass_error,temperature_error,pressure_error,composition_error)
        if (mass_error<=1e-6*max(1.,mass)
            and temperature_error<=0.01 and pressure_error<=0.01
            and composition_error<=1e-6):
            # La alimentación virtual solo existe durante la iteración; la salida
            # final usa el identificador original del reciclado y no la publica.
            result['streams'].pop(guess_id,None)
            result['elapsed_s']=round(total_elapsed,2)
            result['recycle']={'mode':'simple_material','iterations':iteration,
                               'mass_residual_kg_s':mass_error,
                               'temperature_residual_K':temperature_error,
                               'pressure_residual_kPa':pressure_error}
            return result
        # Relajación parcial para disminuir oscilaciones térmicas.
        guessed['mass_flow']=expected
        guessed['temperature_C']=.5*guessed['temperature_C']+.5*temp
        guessed['pressure_kPa']=.5*guessed['pressure_kPa']+.5*pressure
        guessed['composition']={c:.5*guessed['composition'][c]+.5*fractions[c] for c in fractions}
    raise RecycleError('El reciclado no convergió tras '+str(max_iterations)+
                       ' iteraciones (residuos masa/T/P/composición: '+', '.join(f'{v:.5g}' for v in last)+').')


# ---------------------------------------------------------------------------
# Reciclo general: lazos con cualquier equipo, mezclas y varias corrientes de corte.
# ---------------------------------------------------------------------------

GENERAL_MAX_ITERATIONS=15
GENERAL_TIME_LIMIT_S=110


def find_tear_edges(graph):
    """Devuelve las conexiones corriente → equipo que hay que cortar para que el grafo no tenga lazos.
    La búsqueda parte de las corrientes sin entrada (alimentaciones) y corta en cada arista de retorno:
    si la arista vuelve desde una corriente se corta esa; si vuelve desde un equipo se corta la
    conexión que sale de la corriente a la que llega, que también pertenece al lazo."""
    nodes=graph.get('nodes',[]);edges=list(graph.get('edges',[]))
    types={n['id']:n.get('type') for n in nodes}
    order=[n['id'] for n in nodes]
    tears=[]
    while True:
        out={i:[] for i in order}
        for e in edges:
            if e['from'] in out and e['to'] in out:out[e['from']].append(e)
        has_in={e['to'] for e in edges}
        roots=[i for i in order if i not in has_in]+[i for i in order if i in has_in]
        state={};found=None
        def visit(ident):
            nonlocal found
            state[ident]=1
            for e in out[ident]:
                if found:return
                nxt=e['to']
                if state.get(nxt)==1:
                    if types[e['from']]=='MaterialStream':found=e
                    else:
                        following=[x for x in out[nxt] if types[nxt]=='MaterialStream']
                        found=following[0] if following else e
                    return
                if nxt not in state:visit(nxt)
                if found:return
            state[ident]=2
        for root in roots:
            if root not in state:visit(root)
            if found:break
        if not found:return tears
        if types[found['from']]!='MaterialStream':
            raise RecycleError('No se pudo elegir una corriente de corte: el lazo no pasa por una corriente conectada a un equipo.')
        tears.append(found)
        edges=[e for e in edges if e is not found]


def _stream_vector(stream,compounds):
    mass=float(stream['mass_flow_kg_s'])
    fractions=stream['phases'][0]['compounds']
    flows=[mass*float(fractions[c]['mass_fraction']) for c in compounds]
    values=flows+[float(stream['temperature_K'])-273.15,float(stream['pressure_Pa'])/1000]
    if any(not math.isfinite(v) for v in values):
        raise RecycleError('DWSIM devolvió valores no finitos en el reciclado.')
    return values


def _anderson_step(xs,gs,depth=4):
    """Mezcla de Anderson sobre las últimas iteraciones: x_{k+1} = Σ α_i g(x_i) con Σ α_i = 1 que minimiza el residuo."""
    m=min(depth,len(xs)-1)
    n=len(xs[-1])
    fs=[[g-x for g,x in zip(gv,xv)] for xv,gv in zip(xs,gs)]
    if m<1:return list(gs[-1])
    base=fs[-1]
    cols=[[fs[-1][j]-fs[-1-i][j] for j in range(n)] for i in range(1,m+1)]
    # mínimos cuadrados: min || base - Σ γ_i cols_i ||
    a=[[sum(ci[j]*ck[j] for j in range(n)) for ck in cols] for ci in cols]
    b=[sum(ci[j]*base[j] for j in range(n)) for ci in cols]
    for i in range(m):a[i][i]+=1e-14*(a[i][i]+1e-30)+1e-30
    # eliminación gaussiana
    for i in range(m):
        pivot=max(range(i,m),key=lambda r:abs(a[r][i]))
        if abs(a[pivot][i])<1e-300:return list(gs[-1])
        a[i],a[pivot]=a[pivot],a[i];b[i],b[pivot]=b[pivot],b[i]
        for r in range(i+1,m):
            f=a[r][i]/a[i][i]
            for c in range(i,m):a[r][c]-=f*a[i][c]
            b[r]-=f*b[i]
    gamma=[0.0]*m
    for i in range(m-1,-1,-1):
        gamma[i]=(b[i]-sum(a[i][c]*gamma[c] for c in range(i+1,m)))/a[i][i]
    nxt=list(gs[-1])
    for i,g in enumerate(gamma,start=1):
        for j in range(n):nxt[j]-=g*(gs[-1][j]-gs[-1-i][j])
    return nxt


def solve_general_recycle(graph,solve_open,max_iterations=GENERAL_MAX_ITERATIONS,time_limit=GENERAL_TIME_LIMIT_S):
    """Resuelve lazos de reciclo cortando una o más corrientes con alimentaciones virtuales y acelerando con Anderson.
    Las incógnitas de cada corriente de corte son los caudales másicos por componente, T y P.
    solve_open(torn_graph) resuelve el grafo abierto con el motor real."""
    tears=find_tear_edges(graph)
    if not tears:raise RecycleError('El proceso no tiene lazos de reciclo.')
    compounds=list(graph['compounds'])
    by_id={n['id']:n for n in graph['nodes']}
    if any(n.get('type') in ('ConversionReactor','EquilibriumReactor','CSTR','PFR') for n in graph['nodes']):
        raise RecycleError('Los reciclos con reactores quedan para una etapa posterior: por ahora el lazo no puede contener reacción.')
    if any(n.get('type') in ('Adjust','Spec') for n in graph['nodes']):
        raise RecycleError('Un reciclo no puede combinarse con bloques de ajuste en el mismo proceso.')
    # Alimentaciones: sirven de estimación inicial.
    has_in={e['to'] for e in graph['edges']}
    feeds=[n for n in graph['nodes'] if n.get('type')=='MaterialStream' and n['id'] not in has_in and n.get('mass_flow') is not None]
    def feed_vector(feed):
        flow=float(feed.get('mass_flow') or 0)
        comp=feed.get('composition') or {}
        return [flow*float(comp.get(c,0)) for c in compounds]
    total=[0.0]*len(compounds)
    for f in feeds:
        if f.get('composition_basis','mass')=='mass' and f.get('flow_basis','mass')=='mass':
            total=[a+b for a,b in zip(total,feed_vector(f))]
    if sum(total)<=0:total=[1e-3/len(compounds)]*len(compounds)
    t0=float(feeds[0].get('temperature_C',25)) if feeds else 25.0
    p0=float(feeds[0].get('pressure_kPa',101.325)) if feeds else 101.325
    x=[]
    for tear in tears:
        stream=by_id[tear['from']]
        guess=stream.get('recycle_guess') or {}
        if guess:
            comp=guess.get('composition') or {}
            flow=float(guess.get('mass_flow',0))
            x.extend([flow*float(comp.get(c,0)) for c in compounds]+[float(guess.get('temperature_C',t0)),float(guess.get('pressure_kPa',p0))])
        else:
            x.extend(total+[t0,p0])
    n_per=len(compounds)+2
    started=time.monotonic();elapsed=0.0
    xs=[];gs=[];last=None
    virtual_ids=[]
    ids={n['id'] for n in graph['nodes']}
    for k in range(len(tears)):
        vid='tearRecycle'+str(k+1)
        while vid in ids:vid+='X'
        ids.add(vid);virtual_ids.append(vid)
    for iteration in range(1,max_iterations+1):
        if time.monotonic()-started>time_limit:
            raise RecycleError('El reciclado excedió el tiempo de cómputo permitido. Revisá las condiciones.')
        torn=copy.deepcopy(graph)
        for k,tear in enumerate(tears):
            source=by_id[tear['from']]
            vec=x[k*n_per:(k+1)*n_per]
            flows=[max(v,0.0) for v in vec[:len(compounds)]]
            mass=sum(flows)
            if mass<=0:flows=[1e-9]*len(compounds);mass=sum(flows)
            virtual={'id':virtual_ids[k],'type':'MaterialStream','name':'Alimentación virtual de reciclado '+str(k+1),
                     'x':source.get('x',0),'y':source.get('y',0)+35,'mass_flow':mass,
                     'composition':{c:f/mass for c,f in zip(compounds,flows)},
                     'temperature_C':vec[-2],'pressure_kPa':max(vec[-1],1e-3),
                     'flow_basis':'mass','composition_basis':'mass','flash_spec':'TP'}
            torn['nodes'].append(virtual)
            edge=next(e for e in torn['edges'] if e['from']==tear['from'] and e['to']==tear['to'] and e.get('fromIndex',0)==tear.get('fromIndex',0) and e.get('toIndex',0)==tear.get('toIndex',0))
            edge['from']=virtual_ids[k]
            edge.pop('fromIndex',None)
            edge.pop('fromPort',None)
        result=solve_open(torn)
        if not isinstance(result,dict):raise RecycleError('DWSIM no devolvió resultados del reciclado.')
        elapsed+=float(result.get('elapsed_s',0))
        gx=[]
        for tear in tears:
            if tear['from'] not in result.get('streams',{}):raise RecycleError('DWSIM no devolvió los datos de la corriente reciclada.')
            gx.extend(_stream_vector(result['streams'][tear['from']],compounds))
        resid=[g-v for g,v in zip(gx,x)]
        flow_err=0.0;t_err=0.0;p_err=0.0
        for k in range(len(tears)):
            seg=slice(k*n_per,(k+1)*n_per)
            r=resid[seg]
            tot=sum(max(v,0) for v in gx[seg][:len(compounds)])
            flow_err=max(flow_err,max(abs(v) for v in r[:len(compounds)])/max(tot,1e-12))
            t_err=max(t_err,abs(r[-2]));p_err=max(p_err,abs(r[-1]))
        last=(flow_err,t_err,p_err)
        if flow_err<=1e-6 and t_err<=0.01 and p_err<=0.01:
            for vid in virtual_ids:result['streams'].pop(vid,None)
            mass_res=max(sum(abs(v) for v in resid[k*n_per:k*n_per+len(compounds)]) for k in range(len(tears)))
            result['elapsed_s']=round(elapsed,2)
            result['recycle']={'mode':'general_material','iterations':iteration,'tear_streams':[t['from'] for t in tears],
                               'mass_residual_kg_s':mass_res,'temperature_residual_K':t_err,'pressure_residual_kPa':p_err}
            return result
        xs.append(list(x));gs.append(list(gx))
        x=_anderson_step(xs,gs)
        x=[max(v,0.0) if (i%n_per)<len(compounds) else v for i,v in enumerate(x)]
    raise RecycleError('El reciclado no convergió tras '+str(max_iterations)+
                       ' iteraciones (residuo relativo de caudales: '+f'{last[0]:.3g}'+', T: '+f'{last[1]:.3g}'+' K, P: '+f'{last[2]:.3g}'+' kPa).')
