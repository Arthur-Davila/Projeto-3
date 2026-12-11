package com.wxn.backend.integracao;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.wxn.backend.fila.dominio.Conversa;
import com.wxn.backend.fila.repositorio.ConversaRepository;

/** Inicia a demonstração sem histórico antigo; conversas reais ficam preservadas. */
@Component
@ConditionalOnProperty(name = "wxn.whatsapp.simulacao-habilitada", havingValue = "true")
public class LimparSimulacoesAoIniciar implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(LimparSimulacoesAoIniciar.class);
	private final ConversaRepository conversas;

	public LimparSimulacoesAoIniciar(ConversaRepository conversas) {
		this.conversas = conversas;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments args) {
		List<Conversa> anteriores = conversas.findBySimuladaTrue();
		if (!anteriores.isEmpty()) {
			conversas.deleteAll(anteriores);
			log.info("Histórico da demonstração limpo: {} conversa(s) simulada(s).", anteriores.size());
		}
	}
}
